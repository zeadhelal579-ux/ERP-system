// Preserve the affected runs and outgoing deliveries at the time of containment.
using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Models;

public class RecallCase
{
    public int Id { get; set; }
    public Guid RequestId { get; set; }
    public int RawMaterialId { get; set; }
    public RawMaterial Material { get; set; } = null!;
    public DateTime OpenedAt { get; set; }
    public int OpenedById { get; set; }
    public User OpenedBy { get; set; } = null!;
    [MaxLength(500)] public string Reason { get; set; } = "";
    public DateTime? ClosedAt { get; set; }
    public int? ClosedById { get; set; }
    public User? ClosedBy { get; set; }
    [MaxLength(500)] public string? Resolution { get; set; }
    public List<ProductionBatch> Batches { get; set; } = [];
    public List<RecallTarget> Targets { get; set; } = [];
    [Timestamp] public byte[] RowVersion { get; set; } = null!;
}

public class RecallTarget
{
    public int Id { get; set; }
    public int RecallCaseId { get; set; }
    [MaxLength(110)] public string Reference { get; set; } = "";
    [MaxLength(300)] public string Destination { get; set; } = "";
    [Precision(18,2)] public decimal Quantity { get; set; }
    [MaxLength(10)] public string Unit { get; set; } = "";
    public DateTime ShippedAt { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public int? ReviewedById { get; set; }
    public User? ReviewedBy { get; set; }
    [MaxLength(500)] public string? Outcome { get; set; }
    [Timestamp] public byte[] RowVersion { get; set; } = null!;
}
