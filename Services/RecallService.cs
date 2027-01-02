// Lock a source lot and all linked runs together, retaining independent holds and delivery evidence.
using ERP_system.Data;
using ERP_system.Exceptions;
using ERP_system.Models;
using ERP_system.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Services;

public class RecallService(AppDbContext db, IAuditService audit)
{
    public async Task<object> List(CancellationToken ct) =>
        await db.RecallCases.AsNoTracking().AsSplitQuery().OrderByDescending(c => c.Id)
            .Select(c => new
            {
                c.Id, c.Material.LotCode, c.Material.MaterialName, c.RawMaterialId, c.OpenedAt,
                Owner = c.OpenedBy.FullName, c.Reason, c.ClosedAt, c.Resolution, Closer = c.ClosedBy!.FullName,
                Batches = c.Batches.OrderBy(b => b.Id).Select(b => b.BatchNumber),
                Targets = c.Targets.OrderBy(t => t.Id).Select(t => new { t.Id, t.Reference, t.Destination,
                    t.Quantity, t.Unit, t.ShippedAt, t.Outcome, t.ReviewedAt, Reviewer = t.ReviewedBy!.FullName })
            }).ToListAsync(ct);

    public async Task<int> Open(Guid key, int lotId, string reason, int user, CancellationToken ct)
    {
        if (key == Guid.Empty) throw new BusinessRuleException("KEY_REQUIRED", "معرّف الطلب مطلوب");
        var previous = await db.RecallCases.SingleOrDefaultAsync(c => c.RequestId == key, ct);
        if (previous != null)
        {
            if (previous.RawMaterialId != lotId || previous.OpenedById != user || previous.Reason != reason)
                throw new ConflictException("المعرف مستخدم لحالة أخرى", "REQUEST_ID_CONFLICT");
            return previous.Id;
        }
        var lot = await db.RawMaterials.FindAsync([lotId], ct)
            ?? throw NotFoundException.For("دفعة الخامة", "LOT_NOT_FOUND");
        if (lot.IsRecalled) throw new ConflictException("هناك استدعاء مفتوح بالفعل", "RECALL_OPEN");
        lot.IsRecalled = true;

        // Updating the lot and batch versions also detects a concurrent consumption or dispatch.
        var runs = await db.ProductionBatches.Include(b => b.RawMaterial)
            .Include(b => b.Shipment).ThenInclude(s => s!.Customer)
            .Where(b => b.RawMaterialId == lotId || b.MaterialIssues.Any(i => i.RawMaterialId == lotId))
            .ToListAsync(ct);
        var incident = new RecallCase { RequestId = key, Material = lot, Batches = runs,
            OpenedById = user, OpenedAt = DateTime.UtcNow, Reason = reason };
        foreach (var run in runs)
        {
            run.RecallCount++;
            if (run.Shipment is { } shipment)
                incident.Targets.Add(new RecallTarget { Reference = run.BatchNumber, Quantity = run.ProducedQty,
                    Unit = run.OutputUnit ?? run.RawMaterial!.Unit, ShippedAt = shipment.ShippingDate,
                    Destination = Branch(shipment.ClientName, shipment.Customer) });
        }
        var ids = runs.Select(b => b.Id).ToArray();
        var shipped = await db.FinishedPallets.Include(p => p.Dispatch).ThenInclude(d => d!.Customer)
            .Where(p => ids.Contains(p.BatchId) && p.DispatchId != null).ToListAsync(ct);
        foreach (var p in shipped)
            incident.Targets.Add(new RecallTarget { Reference = p.Batch.BatchNumber + " / " + p.Code,
                Quantity = p.Quantity, Unit = p.Batch.OutputUnit ?? p.Batch.RawMaterial!.Unit,
                ShippedAt = p.Dispatch!.ShippedAt, Destination = Branch(p.Dispatch.ClientName, p.Dispatch.Customer) });
        var direct = await db.MaterialSales.Include(s => s.Customer).Where(s => s.RawMaterialId == lotId).ToListAsync(ct);
        foreach (var sale in direct)
            incident.Targets.Add(new RecallTarget { Reference = "Sale #" + sale.Id, Quantity = sale.Quantity,
                Unit = lot.Unit, ShippedAt = sale.SoldAt, Destination = Branch(sale.Customer.Name, sale.Customer) });

        db.RecallCases.Add(incident);
        await audit.LogAsync(user, "Recall_Opened", "Lot", lotId.ToString(), reason);
        await db.SaveChangesAsync(ct);
        return incident.Id;
    }

    private static string Branch(string name, Customer? customer) =>
        customer == null ? name : $"{customer.Code} · {name} · {customer.Area}";

    public async Task<int> Record(int id, int? targetId, string note, int user, CancellationToken ct)
    {
        var incident = await db.RecallCases.AsSplitQuery().Include(c => c.Material)
            .Include(c => c.Batches).Include(c => c.Targets).SingleOrDefaultAsync(c => c.Id == id, ct)
            ?? throw NotFoundException.For("حالة الاستدعاء", "RECALL_NOT_FOUND");
        if (incident.ClosedAt != null) throw new ConflictException("تم إغلاق الاستدعاء", "RECALL_CLOSED");
        if (targetId is int delivery)
        {
            var target = incident.Targets.SingleOrDefault(t => t.Id == delivery)
                ?? throw NotFoundException.For("الشحنة", "DELIVERY_NOT_FOUND");
            if (target.ReviewedAt != null) throw new ConflictException("تم تسجيل المتابعة بالفعل", "ALREADY_REVIEWED");
            target.ReviewedById = user;
            target.ReviewedAt = DateTime.UtcNow;
            target.Outcome = note;
            await audit.LogAsync(user, "Recall_Reviewed", "RecallTarget", delivery.ToString(), note);
        }
        else
        {
            if (incident.Targets.Any(t => t.ReviewedAt == null))
                throw new ConflictException("سجل نتيجة متابعة كل شحنة أولًا", "FOLLOW_UP_PENDING");
            incident.Material.IsRecalled = false;
            foreach (var batch in incident.Batches) batch.RecallCount--;
            incident.ClosedById = user;
            incident.ClosedAt = DateTime.UtcNow;
            incident.Resolution = note;
            await audit.LogAsync(user, "Recall_Closed", "Recall", id.ToString(), note);
        }
        await db.SaveChangesAsync(ct);
        return id;
    }
}
