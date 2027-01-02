// Projects stock, test evidence, fulfillment and sales records without exposing EF entities.
using ERP_system.Data;
using ERP_system.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Services;

public class OperationsQueries(AppDbContext db)
{
    public async Task<object> Lots(bool production, CancellationToken ct)
    {
        var today = DateTime.UtcNow.Date;
        var lots = db.RawMaterials.AsNoTracking();
        if (production)
            lots = lots.Where(m => !m.IsRecalled && m.IsQCApproved && m.CurrentQuantity > 0 && m.ExpiryDate.Date > today);
        return await lots.OrderBy(m => m.Id).Select(m => new
        {
            m.Id, m.MaterialName, m.Category, m.Description, m.Unit, m.PhysicalState, m.CurrentQuantity,
            m.LotCode, m.SupplierLot, m.SupplierName, m.ExpiryDate, m.IsQCApproved, m.IsRecalled, m.ReceivedAt, m.ReceivedQuantity,
            Receiver = m.Receiver!.FullName, Expired = m.ExpiryDate.Date <= today,
            PreviouslyFailed = m.LabResults!.Any(r => !r.IsPassed),
            LastTest = m.LabResults!.OrderByDescending(r => r.Id).Select(r => (DateTime?)r.TestedAt).FirstOrDefault(),
            Fifo = !m.IsRecalled && m.IsQCApproved && m.CurrentQuantity > 0 && m.ExpiryDate.Date > today &&
                !db.RawMaterials.Any(x => x.Id < m.Id && x.MaterialName == m.MaterialName && x.Unit == m.Unit &&
                    x.PhysicalState == m.PhysicalState && x.Category == m.Category && !x.IsRecalled && x.IsQCApproved &&
                    x.CurrentQuantity > 0 && x.ExpiryDate.Date > today)
        }).ToListAsync(ct);
    }

    public async Task<object> History(int id, bool commercial, CancellationToken ct)
    {
        if (!await db.RawMaterials.AnyAsync(m => m.Id == id, ct))
            throw NotFoundException.For("الخامة", "MATERIAL_NOT_FOUND");
        return new
        {
            Tests = await db.LabResults.Where(r => r.RawMaterialId == id).OrderByDescending(r => r.Id)
                .Select(r => new { r.Id, r.TestedAt, Tester = r.TestedByUser!.FullName, r.ResultDetails, r.Notes, r.IsPassed }).ToListAsync(ct),
            Extensions = await db.ExpiryExtensions.Where(e => e.RawMaterialId == id).OrderByDescending(e => e.Id)
                .Select(e => new { e.Id, e.PreviousExpiry, e.NewExpiry, e.Reason, e.CorrectiveAction, e.ApprovedAt,
                    Approver = e.ApprovedBy.FullName, e.LabResultId }).ToListAsync(ct),
            Issues = await db.MaterialIssues.Where(i => i.RawMaterialId == id).OrderByDescending(i => i.Id)
                .Select(i => new { i.Id, i.IssuedAt, i.Quantity, i.Reason, i.StockOrderId, Issuer = i.Issuer.FullName,
                    BatchNumber = i.Batch!.BatchNumber, State = i.ReversedAt != null ? "Reversed" : i.WorkOrderId != null && i.BatchId == null ? "Staged" : i.Batch.CurrentState,
                    Returned = i.ReversedAt != null ? i.Quantity : i.Batch.RawMaterialId == id ? i.Batch.ReturnedMaterialQty : 0 }).ToListAsync(ct),
            Waste = await db.ScrapAndQuarantines.Where(s => s.SourceType == "RawMaterial" && s.ReferenceId == id)
                .OrderByDescending(s => s.Id).Select(s => new { s.Id, s.CreatedAt, s.Quantity, s.ScrapReason, s.FinalDecision,
                    Recorder = s.RecordedBy!.FullName, Reviewer = s.DecisionByUser!.FullName }).ToListAsync(ct),
            Sales = await db.MaterialSales.Where(s => commercial && s.RawMaterialId == id).OrderByDescending(s => s.Id)
                .Select(s => new { s.Id, s.SoldAt, s.Quantity, s.Description, s.CustomerCode, s.Customer.Name, s.Customer.Area,
                    Seller = s.Seller.FullName }).ToListAsync(ct)
        };
    }

    public async Task<object> Orders(bool production, CancellationToken ct) =>
        await db.StockOrders.Where(o => !production || o.Kind == "Production").OrderByDescending(o => o.Id)
            .Select(o => new { o.Id, o.Kind, o.Status, o.RawMaterialId, o.Material!.LotCode, o.MaterialName, o.SupplierName,
                o.Quantity, o.Unit, o.Reason, o.RequestedAt, Requester = o.RequestedBy.FullName, o.ClosedAt,
                Closer = o.ClosedBy!.FullName, o.Resolution }).ToListAsync(ct);

    public async Task<object> Customers(CancellationToken ct) =>
        await db.Customers.OrderBy(c => c.Name).ThenBy(c => c.Area).Select(c => new { c.Code, c.Name, c.Area }).ToListAsync(ct);

    public async Task<object> Sales(CancellationToken ct)
    {
        var materials = await db.MaterialSales.Select(s => new SaleLine("Material", s.Id, s.Material.LotCode,
            s.Material.MaterialName, s.Description, s.CustomerCode, s.Customer.Name, s.Customer.Area,
            s.Quantity, s.Material.Unit, s.UnitPrice, s.SoldAt, s.Seller.FullName)).ToListAsync(ct);
        var pallets = await db.FinishedPallets.Where(p => p.DispatchId != null).Select(p => new SaleLine("Pallet",
            p.Id, p.Batch.BatchNumber, p.Batch.Product!.ProductName, p.Code + " · " + p.Dispatch!.TruckPlates,
            p.Dispatch.CustomerCode, p.Dispatch.ClientName, p.Dispatch.Customer!.Area, p.Quantity, p.Batch.OutputUnit ?? p.Batch.RawMaterial!.Unit,
            p.Dispatch.UnitPrice, p.Dispatch.ShippedAt, p.Dispatch.Operator.FullName)).ToListAsync(ct);
        var legacy = await db.ShippingLogs.Select(s => new SaleLine("Batch", s.Id, s.ProductionBatch!.BatchNumber,
            s.ProductionBatch.Product!.ProductName, s.TruckPlates, s.CustomerCode, s.ClientName, s.Customer!.Area,
            s.ProductionBatch.ProducedQty, s.ProductionBatch.OutputUnit ?? s.ProductionBatch.RawMaterial!.Unit, s.UnitPrice, s.ShippingDate,
            s.ShippedByUser!.FullName)).ToListAsync(ct);
        return materials.Concat(pallets).Concat(legacy).OrderByDescending(s => s.Date);
    }

    private record SaleLine(string Kind, int Id, string? Reference, string Item, string Description, string? CustomerCode,
        string Name, string? Area, decimal Quantity, string Unit, decimal? UnitPrice, DateTime Date, string Operator)
    {
        public decimal? Total => UnitPrice.HasValue ? decimal.Round(Quantity * UnitPrice.Value, 2, MidpointRounding.AwayFromZero) : null;
    }

    public async Task<object> Output(CancellationToken ct) =>
        await db.ProductionBatches.AsSplitQuery().OrderByDescending(b => b.Id).Select(b => new
        {
            b.Id, b.BatchNumber, b.ProductId, b.Product!.ProductName, b.Product.SKU, b.RawMaterialId,
            b.RawMaterial!.MaterialName, b.RawMaterial.LotCode, Unit = b.OutputUnit ?? b.RawMaterial.Unit, b.TargetQty, b.OutputUnit, LinePaused = db.WorkOrders.Any(w => w.BatchId == b.Id && w.Status == "Paused"), b.CurrentState, IsHeld = b.IsHeld || b.RecallCount > 0, b.RecallCount, b.IsReworked,
            Plan = db.WorkOrders.Where(w => w.BatchId == b.Id).Select(w => new { w.Id, w.Line, w.Shift, w.Date, w.Recipe.Name, w.Recipe.Revision }).FirstOrDefault(),
            RecallLots = db.RecallCases.Where(c => c.ClosedAt == null && c.Batches.Any(run => run.Id == b.Id)).Select(c => c.Material.LotCode).ToList(),
            b.CreatedAt, b.ExpiryDate, b.IssuedMaterialQty, b.ProducedQty, b.ReturnedMaterialQty, b.ScrapQty,
            Packed = db.FinishedPallets.Where(p => p.BatchId == b.Id).Sum(p => p.Quantity),
            Shipped = b.Shipment != null ? b.ProducedQty :
                db.FinishedPallets.Where(p => p.BatchId == b.Id && p.DispatchId != null).Sum(p => p.Quantity),
            PreviouslyFailed = b.LabResults!.Any(r => !r.IsPassed),
            Inputs = b.MaterialIssues.Select(i => new { i.Id, i.Material.IsRecalled, i.Material.LotCode, i.Quantity, i.Material.Unit, i.Material.MaterialName }),
            Tests = b.LabResults!.OrderByDescending(r => r.Id).Select(r => new
                { r.Id, r.TestedAt, Tester = r.TestedByUser!.FullName, r.ResultDetails, r.IsPassed, r.Notes })
        }).ToListAsync(ct);
}
