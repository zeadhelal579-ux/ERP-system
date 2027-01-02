// Turns fixed recipe revisions into auditable, all-or-nothing warehouse picks and line runs.
using ERP_system.Data;
using ERP_system.DTOs;
using ERP_system.Exceptions;
using ERP_system.Models;
using ERP_system.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Services;

public class PlanningService(AppDbContext db, IAuditService audit)
{
    private static DateOnly Today => DateOnly.FromDateTime(DateTime.UtcNow);
    private static DateTime Cutoff(WorkOrder order) =>
        (order.Date > Today ? order.Date : Today).ToDateTime(TimeOnly.MinValue);

    public async Task<object> Board(CancellationToken ct)
    {
        var recipes = await db.Recipes.AsNoTracking().OrderByDescending(r => r.Id)
            .Select(r => new { r.Id, r.ProductId, r.Product.ProductName, r.Name, r.Revision, r.Output, r.Unit,
                Items = r.Items.OrderBy(i => i.Id).Select(i => new { i.MaterialName, i.PhysicalState,
                    i.Category, i.Unit, i.Quantity, i.UnitCost }) }).ToListAsync(ct);
        var orders = await db.WorkOrders.AsNoTracking().AsSplitQuery().OrderByDescending(w => w.Id)
            .Select(w => new { w.Id, w.RecipeId, w.Date, w.Line, w.Shift, w.Target, w.Overhead, w.Status,
                Version = w.RowVersion, w.Cancellation, w.BatchId, w.Batch!.BatchNumber, w.Batch.CurrentState, IsHeld = w.Batch != null && (w.Batch.IsHeld || w.Batch.RecallCount > 0),
                Produced = (decimal?)w.Batch!.ProducedQty, CreatedAt = (DateTime?)w.Batch.CreatedAt, w.FinishedAt,
                Stops = w.Stops.OrderByDescending(s => s.Id).Select(s => new { s.StartedAt, s.EndedAt, s.Reason, s.Resolution }),
                Picks = w.Issues.OrderBy(i => i.Id).Select(i => new { i.Material.MaterialName, i.Material.LotCode,
                    i.Material.Unit, i.Quantity, i.Material.ExpiryDate, i.Material.IsQCApproved, i.Material.IsRecalled, i.ReversedAt }) })
            .ToListAsync(ct);
        return new { recipes, orders };
    }

    private static void CheckPrice(decimal price)
    {
        if (price != 0) StockPolicy.Quantity(price, "EGP");
    }

    private static void CheckKey(Guid id)
    {
        if (id == Guid.Empty) throw new BusinessRuleException("KEY_REQUIRED", "معرّف الطلب مطلوب");
    }

    public async Task<object> Publish(RecipeInput input, int user, CancellationToken ct)
    {
        CheckKey(input.RequestId);
        StockPolicy.Quantity(input.Output, input.Unit);
        if (!await db.Products.AnyAsync(p => p.Id == input.ProductId, ct))
            throw NotFoundException.For("المنتج", "PRODUCT_NOT_FOUND");
        var recipe = new Recipe { Name = input.Name.Trim(), ProductId = input.ProductId,
            RequestId = input.RequestId, Output = input.Output, Unit = input.Unit,
            Revision = (await db.Recipes.Where(r => r.ProductId == input.ProductId)
                .MaxAsync(r => (int?)r.Revision, ct) ?? 0) + 1 };
        foreach (var inputItem in input.Items)
        {
            if (inputItem == null) throw new BusinessRuleException("MISSING_ITEM", "اختر كل المكونات");
            var lot = await db.RawMaterials.FindAsync([inputItem.LotId], ct)
                ?? throw NotFoundException.For("الخامة", "MATERIAL_NOT_FOUND");
            StockPolicy.Quantity(inputItem.Quantity, lot.Unit);
            CheckPrice(inputItem.UnitCost);
            if (recipe.Items.Any(i => Matches(i, lot)))
                throw new BusinessRuleException("DUPLICATE_COMPONENT", "اجمع كمية الصنف في سطر واحد");
            recipe.Items.Add(new RecipeItem { MaterialName = lot.MaterialName, Unit = lot.Unit,
                Category = lot.Category, PhysicalState = lot.PhysicalState, Quantity = inputItem.Quantity,
                UnitCost = inputItem.UnitCost });
        }
        db.Recipes.Add(recipe);
        await audit.LogAsync(user, "Recipe_Published", "Product", recipe.ProductId.ToString(), $"v{recipe.Revision} · {recipe.Name}");
        await db.SaveChangesAsync(ct);
        return new { recipe.Id, recipe.Revision };
    }

    private static bool Matches(RecipeItem i, RawMaterial m) =>
        string.Equals(i.MaterialName, m.MaterialName, StringComparison.OrdinalIgnoreCase) &&
        i.Unit == m.Unit && i.Category == m.Category && i.PhysicalState == m.PhysicalState;

    private static decimal Required(RecipeItem item, WorkOrder order)
    {
        var scale = item.Unit == "pcs" ? 1 : 100;
        var quantity = decimal.Ceiling(item.Quantity * order.Target * scale / order.Recipe.Output) / scale;
        StockPolicy.Quantity(quantity, item.Unit);
        return quantity;
    }

    public async Task<object> Schedule(ScheduleInput input, int user, CancellationToken ct)
    {
        CheckKey(input.RequestId);
        var recipe = await db.Recipes.Include(r => r.Items).SingleOrDefaultAsync(r => r.Id == input.RecipeId, ct)
            ?? throw NotFoundException.For("الوصفة", "RECIPE_NOT_FOUND");
        StockPolicy.Quantity(input.Target, recipe.Unit);
        CheckPrice(input.Overhead);
        if (input.Date < Today) throw new BusinessRuleException("PAST_DATE", "اختار اليوم أو تاريخ لاحق");
        var line = string.Join(' ', input.Line.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)).ToUpperInvariant();
        if (await db.WorkOrders.AnyAsync(w => w.Line == line && w.Date == input.Date && w.Shift == input.Shift && w.Status != "Cancelled", ct))
            throw new ConflictException("الخط محجوز في الوردية دي", "SHIFT_TAKEN");
        var order = new WorkOrder { RequestId = input.RequestId, Recipe = recipe, Date = input.Date, Line = line,
            Shift = input.Shift, Target = input.Target, Overhead = input.Overhead };
        foreach (var item in recipe.Items) Required(item, order);
        db.WorkOrders.Add(order);
        await audit.LogAsync(user, "Work_Scheduled", "Recipe", recipe.Id.ToString(), $"{line} · {input.Date} · {input.Shift} · {input.Target}");
        await db.SaveChangesAsync(ct);
        return new { order.Id };
    }

    private async Task Stage(WorkOrder order, int user, CancellationToken ct)
    {
        var cutoff = Cutoff(order);
        foreach (var item in order.Recipe.Items.OrderBy(i => i.Id))
        {
            var remaining = Required(item, order);
            var lots = await db.RawMaterials.Where(m => m.MaterialName == item.MaterialName && m.Unit == item.Unit &&
                m.Category == item.Category && m.PhysicalState == item.PhysicalState && !m.IsRecalled && m.IsQCApproved &&
                m.CurrentQuantity > 0 && m.ExpiryDate.Date > cutoff).OrderBy(m => m.Id).ToListAsync(ct);
            foreach (var lot in lots.Where(m => Matches(item, m)))
            {
                var quantity = Math.Min(remaining, lot.CurrentQuantity);
                lot.CurrentQuantity -= quantity;
                order.Issues.Add(new MaterialIssue { Material = lot, Quantity = quantity, IssuedBy = user,
                    IssuedAt = DateTime.UtcNow, Reason = $"WO-{order.Id} · {order.Recipe.Name}" });
                remaining -= quantity;
                if (remaining == 0) break;
            }
            if (remaining > 0) throw new ConflictException($"عجز في {item.MaterialName} · {remaining} {item.Unit}", "SHORTAGE");
        }
        order.Status = "Staged";
    }

    public async Task<object> Apply(int id, string operation, TransitionInput input, int user, CancellationToken ct)
    {
        var order = await db.WorkOrders.AsSplitQuery().Include(w => w.Recipe).ThenInclude(r => r.Items)
            .Include(w => w.Issues).ThenInclude(i => i.Material).Include(w => w.Stops)
            .SingleOrDefaultAsync(w => w.Id == id, ct) ?? throw NotFoundException.For("أمر الإنتاج", "WORK_NOT_FOUND");
        if (Convert.ToBase64String(order.RowVersion) != input.Version)
            throw new ConflictException("حدّث أمر الإنتاج قبل المتابعة", "STALE_ORDER");
        var reason = input.Reason?.Trim();
        if (operation is "reverse" or "cancel" or "pause" or "resume" && string.IsNullOrEmpty(reason))
            throw new BusinessRuleException("REASON_REQUIRED", "اكتب سبب الإجراء");
        var picks = order.Issues.Where(i => i.ReversedAt == null).OrderBy(i => i.Id).ToList();
        switch (operation, order.Status)
        {
            case ("stage", "Planned"):
                await Stage(order, user, ct);
                break;
            case ("reverse", "Staged"):
                foreach (var issue in picks)
                {
                    issue.Material.CurrentQuantity += issue.Quantity;
                    issue.ReversedAt = DateTime.UtcNow;
                    issue.Reason += $" · {reason}";
                }
                order.Status = "Planned";
                break;
            case ("cancel", "Planned"):
                order.Status = "Cancelled";
                order.Cancellation = reason;
                break;
            case ("start", "Staged"):
                if (order.Date > Today) throw new ConflictException("انتظر يوم التشغيل", "FUTURE_SHIFT");
                if (await db.WorkOrders.AnyAsync(w => w.Line == order.Line && (w.Status == "Running" || w.Status == "Paused"), ct))
                    throw new ConflictException("الخط مشغول بأمر آخر", "LINE_BUSY");
                if (picks.Count == 0 || picks.Any(i => i.Material.IsRecalled || !i.Material.IsQCApproved || i.Material.ExpiryDate.Date <= DateTime.UtcNow.Date))
                    throw new ConflictException("راجع صلاحية واعتماد المكونات وأعد التجهيز", "PICK_BLOCKED");
                foreach (var issue in picks)
                    db.Entry(issue.Material).Property(m => m.IsQCApproved).IsModified = true;
                order.Batch = new ProductionBatch { BatchNumber = $"WO-{id:D6}", ProductId = order.Recipe.ProductId,
                    TargetQty = order.Target, OutputUnit = order.Recipe.Unit, MaterialIssues = picks,
                    RawMaterialId = picks[0].RawMaterialId, IssuedMaterialQty = picks[0].Quantity, CreatedBy = user };
                order.Status = "Running";
                break;
            case ("pause", "Running"):
                order.Stops.Add(new LineStop { StartedAt = DateTime.UtcNow, Reason = reason! });
                order.Status = "Paused";
                break;
            case ("resume", "Paused"):
                var batch = await db.ProductionBatches.SingleAsync(b => b.Id == order.BatchId, ct);
                db.Entry(batch).Property(b => b.CurrentState).IsModified = true;
                if (batch.RecallCount > 0 || batch.IsHeld)
                    throw new ConflictException("التشغيلة محجوزة", "BATCH_HELD");
                var stop = order.Stops.Single(s => s.EndedAt == null);
                stop.EndedAt = DateTime.UtcNow;
                stop.Resolution = reason;
                order.Status = "Running";
                break;
            default:
                throw new ConflictException("الإجراء غير متاح في الحالة الحالية", "WORK_STATE");
        }
        await audit.LogAsync(user, "Work_" + operation, "WorkOrder", id.ToString(), reason);
        await db.SaveChangesAsync(ct);
        return new { order.Id, order.Status, order.BatchId };
    }
}
