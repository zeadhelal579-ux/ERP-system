// Shared stock rules for requests, consumption and both sales channels.
using ERP_system.Data;
using ERP_system.Exceptions;
using ERP_system.Models;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Services;

public static class StockPolicy
{
    public static void Quantity(decimal value, string unit)
    {
        if (value <= 0 || value > 999999999 || decimal.Round(value, unit == "pcs" ? 0 : 2) != value)
            throw new BusinessRuleException("INVALID_AMOUNT", "أدخل قيمة موجبة بمنزلتين على الأكثر وعددًا صحيحًا للقطع");
    }

    public static async Task EnsureAvailable(AppDbContext db, RawMaterial lot, decimal quantity, CancellationToken ct)
    {
        Quantity(quantity, lot.Unit);
        var today = DateTime.UtcNow.Date;
        if (lot.IsRecalled) throw new ConflictException("الدفعة موقوفة للاستدعاء", "RECALL_OPEN");
        if (!lot.IsQCApproved || lot.ExpiryDate.Date <= today)
            throw new BusinessRuleException("MATERIAL_NOT_QC_APPROVED", "الخامة غير معتمدة أو انتهت صلاحيتها");
        if (quantity > lot.CurrentQuantity)
            throw new BusinessRuleException("INSUFFICIENT_QUANTITY", "الكمية أكبر من المتاح في الدفعة");
        var first = await db.RawMaterials.Where(m => m.Id < lot.Id && m.MaterialName == lot.MaterialName &&
                m.Category == lot.Category && m.PhysicalState == lot.PhysicalState && m.Unit == lot.Unit &&
                !m.IsRecalled && m.IsQCApproved && m.CurrentQuantity > 0 && m.ExpiryDate.Date > today)
            .OrderBy(m => m.Id).Select(m => new { m.Id, m.LotCode }).FirstOrDefaultAsync(ct);
        if (first != null)
            throw new ConflictException($"اصرف الأقدم أولاً FIFO · {first.LotCode ?? first.Id.ToString()}", "FIFO_REQUIRED");
    }

    public static async Task<Customer> Buyer(AppDbContext db, string code, decimal price, CancellationToken ct, string? name = null)
    {
        Quantity(price, "EGP");
        var buyer = await db.Customers.FindAsync([code.Trim().ToUpperInvariant()], ct)
            ?? throw NotFoundException.For("العميل", "CUSTOMER_NOT_FOUND");
        if (name != null && buyer.Name != name.Trim())
            throw new ConflictException("اسم العميل لا يطابق الكود", "CUSTOMER_MISMATCH");
        return buyer;
    }

    public static async Task<StockOrder> Pending(AppDbContext db, int id, string? kind, CancellationToken ct)
    {
        var order = await db.StockOrders.FindAsync([id], ct)
            ?? throw NotFoundException.For("الطلب", "ORDER_NOT_FOUND");
        if (order.Status != "Pending" || (kind != null && order.Kind != kind))
            throw new ConflictException("الطلب غير متاح لهذه الحركة", "ORDER_UNAVAILABLE");
        return order;
    }
}
