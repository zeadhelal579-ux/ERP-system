// Validated inputs to warehouse, catalog and quality commands.
using System.ComponentModel.DataAnnotations;

namespace ERP_system.DTOs;

public record PurchaseInput(Guid RequestId, [Required, StringLength(100)] string MaterialName,
    [Required, StringLength(100)] string SupplierName, [Required, RegularExpression("kg|L|pcs")] string Unit,
    decimal Quantity, [Required, StringLength(500)] string Reason);
public record RequestInput(Guid RequestId, int RawMaterialId, decimal Quantity, [Required, StringLength(500)] string Reason);
public record CloseInput([Required, StringLength(500)] string Reason);
public record CustomerInput([Required, RegularExpression("[a-zA-Z0-9-]{1,30}")] string Code,
    [Required, StringLength(100)] string Name, [Required, StringLength(100)] string Area);
public record SaleInput(Guid RequestId, int RawMaterialId, decimal Quantity, decimal UnitPrice,
    [Required, StringLength(30)] string CustomerCode, [Required, StringLength(500)] string Description);
public record ExtensionInput(DateTime NewExpiry, [Required, StringLength(500)] string Reason,
    [Required, StringLength(500)] string CorrectiveAction);
public record ProductInput([Required, StringLength(100)] string ProductName, [Required, StringLength(50)] string Sku);
