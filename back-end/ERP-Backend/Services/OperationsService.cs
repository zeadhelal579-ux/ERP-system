// Writes orders, master data, stock sales and QC extensions atomically with audit records.
using ERP_system.Data;
using ERP_system.DTOs;
using ERP_system.Exceptions;
using ERP_system.Models;
using ERP_system.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Services;

public class OperationsService(AppDbContext db, IAuditService audit)
{
    public async Task<int> Purchase(PurchaseInput input, int user, CancellationToken ct)
    {
        StockPolicy.Quantity(input.Quantity, input.Unit);
        return await AddOrder(new StockOrder
        {
            Kind = "Purchase", RequestId = input.RequestId, MaterialName = input.MaterialName.Trim(),
            SupplierName = input.SupplierName.Trim(), Quantity = input.Quantity, Unit = input.Unit,
            RequestedById = user, Reason = input.Reason.Trim()
        }, ct);
    }

    public async Task<int> Request(RequestInput input, int user, CancellationToken ct)
    {
        var lot = await GetLot(input.RawMaterialId, ct);
        var order = new StockOrder
        {
            Kind = "Production", RequestId = input.RequestId, RawMaterialId = lot.Id, MaterialName = lot.MaterialName,
            Unit = lot.Unit, Quantity = input.Quantity, RequestedById = user, Reason = input.Reason.Trim()
        };
        return await AddOrder(order, ct, lot);
    }

    private async Task<int> AddOrder(StockOrder order, CancellationToken ct, RawMaterial? lot = null)
    {
        if (order.RequestId == Guid.Empty) throw InvalidKey();
        var old = await db.StockOrders.SingleOrDefaultAsync(o => o.RequestId == order.RequestId, ct);
        if (old != null)
        {
            if (old.Kind != order.Kind || old.RequestedById != order.RequestedById || old.MaterialName != order.MaterialName ||
                old.SupplierName != order.SupplierName || old.Quantity != order.Quantity || old.Unit != order.Unit ||
                old.Reason != order.Reason || (lot != null && old.RawMaterialId != lot.Id)) throw InvalidKey();
            return old.Id;
        }
        if (lot != null)
        {
            await StockPolicy.EnsureAvailable(db, lot, order.Quantity, ct);
            // Include the lot version in the transaction without reserving any stock.
            db.Entry(lot).Property(m => m.CurrentQuantity).IsModified = true;
        }
        db.StockOrders.Add(order);
        await audit.LogAsync(order.RequestedById, "Order_Opened", order.Kind, order.RequestId.ToString(), order.Reason);
        await db.SaveChangesAsync(ct);
        return order.Id;
    }

    public async Task<int> Close(int id, CloseInput input, int user, CancellationToken ct)
    {
        var order = await StockPolicy.Pending(db, id, null, ct);
        order.Close(order.Kind == "Purchase" ? "Cancelled" : "Rejected", user, input.Reason.Trim());
        await audit.LogAsync(user, "Order_Closed", order.Kind, id.ToString(), order.Resolution);
        await db.SaveChangesAsync(ct);
        return id;
    }

    public async Task<string> Customer(CustomerInput input, int user, CancellationToken ct)
    {
        var code = input.Code.Trim().ToUpperInvariant();
        if (await db.Customers.AnyAsync(c => c.Code == code, ct))
            throw new ConflictException("كود الفرع مسجل بالفعل", "DUPLICATE_CODE");
        db.Customers.Add(new Customer { Code = code, Name = input.Name.Trim(), Area = input.Area.Trim() });
        await audit.LogAsync(user, "Customer_Added", "Customer", code);
        await db.SaveChangesAsync(ct);
        return code;
    }

    public async Task<int> Product(ProductInput input, int user, CancellationToken ct)
    {
        var sku = input.Sku.Trim().ToUpperInvariant();
        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        if (await db.Products.AnyAsync(p => p.SKU == sku, ct))
            throw new ConflictException("كود المنتج مسجل بالفعل", "DUPLICATE_SKU");
        var product = new Product { ProductName = input.ProductName.Trim(), SKU = sku };
        db.Products.Add(product);
        await audit.LogAsync(user, "Product_Added", "Product", sku);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return product.Id;
    }

    public async Task<int> Sell(SaleInput input, int user, CancellationToken ct)
    {
        if (input.RequestId == Guid.Empty) throw InvalidKey();
        var buyer = await StockPolicy.Buyer(db, input.CustomerCode, input.UnitPrice, ct);
        var old = await db.MaterialSales.SingleOrDefaultAsync(s => s.RequestId == input.RequestId, ct);
        if (old != null)
        {
            if (old.SellerId != user || old.RawMaterialId != input.RawMaterialId || old.Quantity != input.Quantity ||
                old.UnitPrice != input.UnitPrice || old.CustomerCode != buyer.Code || old.Description != input.Description.Trim())
                throw InvalidKey();
            return old.Id;
        }
        var lot = await GetLot(input.RawMaterialId, ct);
        await StockPolicy.EnsureAvailable(db, lot, input.Quantity, ct);
        var sale = new MaterialSale
        {
            RequestId = input.RequestId, Material = lot, Customer = buyer, SellerId = user,
            Quantity = input.Quantity, UnitPrice = input.UnitPrice, Description = input.Description.Trim()
        };
        lot.CurrentQuantity -= sale.Quantity;
        db.MaterialSales.Add(sale);
        await audit.LogAsync(user, "Material_Sold", "Lot", lot.LotCode ?? lot.Id.ToString(),
            $"{buyer.Code} · {sale.Quantity} {lot.Unit} · {sale.Description}");
        await db.SaveChangesAsync(ct);
        return sale.Id;
    }

    public async Task<int> Extend(int id, ExtensionInput input, int user, CancellationToken ct)
    {
        var lot = await GetLot(id, ct);
        var today = DateTime.UtcNow.Date;
        var last = await db.LabResults.Where(r => r.RawMaterialId == id).OrderByDescending(r => r.Id).FirstOrDefaultAsync(ct);
        if (lot.ExpiryDate.Date > today || input.NewExpiry.Date <= today || !lot.IsQCApproved ||
            last == null || !last.IsPassed || last.TestedAt.Date < lot.ExpiryDate.Date)
            throw new BusinessRuleException("RETEST_REQUIRED", "يجب انتهاء الصلاحية ونجاح إعادة الفحص ثم اختيار تاريخ مستقبلي");
        var extension = new ExpiryExtension
        {
            Material = lot, PreviousExpiry = lot.ExpiryDate, NewExpiry = input.NewExpiry.Date, LabResult = last,
            Reason = input.Reason.Trim(), CorrectiveAction = input.CorrectiveAction.Trim(), ApprovedById = user
        };
        db.ExpiryExtensions.Add(extension);
        lot.ExpiryDate = extension.NewExpiry;
        await audit.LogAsync(user, "Expiry_Extended", "Lot", lot.LotCode ?? id.ToString(),
            $"{extension.PreviousExpiry:d} → {lot.ExpiryDate:d} · {extension.Reason} · {extension.CorrectiveAction}");
        await db.SaveChangesAsync(ct);
        return extension.Id;
    }

    private async Task<RawMaterial> GetLot(int id, CancellationToken ct) =>
        await db.RawMaterials.FindAsync([id], ct) ?? throw NotFoundException.For("الخامة", "MATERIAL_NOT_FOUND");

    private static ConflictException InvalidKey() => new("معرف الطلب مفقود أو مستخدم لحركة أخرى", "REQUEST_ID_CONFLICT");
}
