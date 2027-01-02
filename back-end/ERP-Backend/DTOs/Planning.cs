// Validates planning commands at the HTTP boundary.
using System.ComponentModel.DataAnnotations;

namespace ERP_system.DTOs;

public record ComponentInput(int LotId, decimal Quantity, decimal UnitCost);
public record RecipeInput(Guid RequestId, int ProductId, [Required, StringLength(80)] string Name,
    decimal Output, [Required, RegularExpression("kg|L|pcs")] string Unit,
    [Required, MinLength(1), MaxLength(40)] List<ComponentInput> Items);
public record ScheduleInput(Guid RequestId, int RecipeId, DateOnly Date, [Required, StringLength(40)] string Line,
    [Required, RegularExpression("Morning|Evening|Night")] string Shift, decimal Target, decimal Overhead);
public record TransitionInput([Required, StringLength(20)] string Version, [StringLength(300)] string? Reason);
