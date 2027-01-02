// Immutable recipe revisions, shift reservations and logged production interruptions.
using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Models;

public class Recipe
{
    public int Id { get; set; }
    public Guid RequestId { get; set; }
    public int ProductId { get; set; }
    public Product Product { get; set; } = null!;
    public int Revision { get; set; }
    [MaxLength(80)] public string Name { get; set; } = "";
    [Precision(18,2)] public decimal Output { get; set; }
    [MaxLength(10)] public string Unit { get; set; } = "";
    public List<RecipeItem> Items { get; set; } = [];
}

public class RecipeItem
{
    public int Id { get; set; }
    public int RecipeId { get; set; }
    [MaxLength(100)] public string MaterialName { get; set; } = "";
    [MaxLength(50)] public string PhysicalState { get; set; } = "";
    [MaxLength(24)] public string Category { get; set; } = "";
    [MaxLength(10)] public string Unit { get; set; } = "";
    [Precision(18,2)] public decimal Quantity { get; set; }
    [Precision(18,2)] public decimal UnitCost { get; set; }
}

public class WorkOrder
{
    public int Id { get; set; }
    public Guid RequestId { get; set; }
    public int RecipeId { get; set; }
    public Recipe Recipe { get; set; } = null!;
    public DateOnly Date { get; set; }
    [MaxLength(40)] public string Line { get; set; } = "";
    [MaxLength(12)] public string Shift { get; set; } = "";
    [Precision(18,2)] public decimal Target { get; set; }
    [Precision(18,2)] public decimal Overhead { get; set; }
    [MaxLength(16)] public string Status { get; set; } = "Planned";
    [MaxLength(300)] public string? Cancellation { get; set; }
    public int? BatchId { get; set; }
    public ProductionBatch? Batch { get; set; }
    public DateTime? FinishedAt { get; set; }
    public List<MaterialIssue> Issues { get; set; } = [];
    public List<LineStop> Stops { get; set; } = [];
    [Timestamp] public byte[] RowVersion { get; set; } = null!;
}

public class LineStop
{
    public int Id { get; set; }
    public int WorkOrderId { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime? EndedAt { get; set; }
    [MaxLength(300)] public string Reason { get; set; } = "";
    [MaxLength(300)] public string? Resolution { get; set; }
}
