// Warehouse requests, customer branches, lot sales and signed shelf-life changes.
using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Models;

public class StockOrder
{
    public int Id { get; set; }
    public Guid RequestId { get; set; }
    [MaxLength(20)] public string Kind { get; set; } = "";
    [MaxLength(20)] public string Status { get; set; } = "Pending";
    [MaxLength(100)] public string MaterialName { get; set; } = "";
    [MaxLength(100)] public string? SupplierName { get; set; }
    [MaxLength(10)] public string Unit { get; set; } = "";
    [Precision(18, 2)] public decimal Quantity { get; set; }
    [MaxLength(500)] public string Reason { get; set; } = "";
    public int? RawMaterialId { get; set; }
    public RawMaterial? Material { get; set; }
    public int RequestedById { get; set; }
    public User RequestedBy { get; set; } = null!;
    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    public int? ClosedById { get; set; }
    public User? ClosedBy { get; set; }
    public DateTime? ClosedAt { get; set; }
    [MaxLength(500)] public string? Resolution { get; set; }
    [Timestamp] public byte[]? RowVersion { get; set; }

    public void Close(string status, int userId, string? note = null)
    {
        Status = status;
        ClosedById = userId;
        ClosedAt = DateTime.UtcNow;
        Resolution = note;
    }
}

public class Customer
{
    [Key, MaxLength(30)] public string Code { get; set; } = "";
    [MaxLength(100)] public string Name { get; set; } = "";
    [MaxLength(100)] public string Area { get; set; } = "";
}

public class MaterialSale
{
    public int Id { get; set; }
    public Guid RequestId { get; set; }
    public int RawMaterialId { get; set; }
    public RawMaterial Material { get; set; } = null!;
    public string CustomerCode { get; set; } = "";
    public Customer Customer { get; set; } = null!;
    [Precision(18, 2)] public decimal Quantity { get; set; }
    [Precision(18, 2)] public decimal UnitPrice { get; set; }
    [MaxLength(500)] public string Description { get; set; } = "";
    public int SellerId { get; set; }
    public User Seller { get; set; } = null!;
    public DateTime SoldAt { get; set; } = DateTime.UtcNow;
}

public class ExpiryExtension
{
    public int Id { get; set; }
    public int RawMaterialId { get; set; }
    public RawMaterial Material { get; set; } = null!;
    public DateTime PreviousExpiry { get; set; }
    public DateTime NewExpiry { get; set; }
    [MaxLength(500)] public string Reason { get; set; } = "";
    [MaxLength(500)] public string CorrectiveAction { get; set; } = "";
    public int ApprovedById { get; set; }
    public User ApprovedBy { get; set; } = null!;
    public int LabResultId { get; set; }
    public LabResult LabResult { get; set; } = null!;
    public DateTime ApprovedAt { get; set; } = DateTime.UtcNow;
}
