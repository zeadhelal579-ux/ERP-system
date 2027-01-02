// Role-specific factory reads and commands under the existing versioned API.
using ERP_system.Common;
using ERP_system.DTOs;
using ERP_system.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ERP_system.Controllers;

[Route("api/v1/operations")]
[Authorize]
public class OperationsController(OperationsQueries queries, OperationsService service) : BaseApiController
{
    private const string Store = "SuperAdmin,Storekeeper";
    private const string Commercial = Store + ",GeneralManager";
    private const string Shared = Commercial + ",ProductionManager";
    private const string Inspection = Commercial + ",LabTech,QualityManager";

    [HttpGet("lots"), Authorize(Roles = Inspection + ",ProductionManager")]
    public async Task<IActionResult> Lots(CancellationToken ct) =>
        Success(await queries.Lots(User.IsInRole("ProductionManager"), ct));

    [HttpGet("lots/{id:int}"), Authorize(Roles = Inspection)]
    public async Task<IActionResult> History(int id, CancellationToken ct) =>
        Success(await queries.History(id, !User.IsInRole("LabTech"), ct));

    [HttpGet("output"), Authorize(Roles = Inspection + ",ProductionManager")]
    public async Task<IActionResult> Output(CancellationToken ct) => Success(await queries.Output(ct));

    [HttpGet("orders"), Authorize(Roles = Shared)]
    public async Task<IActionResult> Orders(CancellationToken ct) =>
        Success(await queries.Orders(User.IsInRole("ProductionManager"), ct));

    [HttpGet("customers"), Authorize(Roles = Commercial)]
    public async Task<IActionResult> Customers(CancellationToken ct) => Success(await queries.Customers(ct));

    [HttpGet("sales"), Authorize(Roles = Commercial)]
    public async Task<IActionResult> Sales(CancellationToken ct) => Success(await queries.Sales(ct));

    [WriteScope("stock")]
    [HttpPost("purchases"), Authorize(Roles = Store)]
    public async Task<IActionResult> Purchase(PurchaseInput input, CancellationToken ct) =>
        Success(await service.Purchase(input, CurrentUserId, ct));

    [WriteScope("production")]
    [HttpPost("requests"), Authorize(Roles = "ProductionManager,SuperAdmin")]
    public async Task<IActionResult> RequestMaterial(RequestInput input, CancellationToken ct) =>
        Success(await service.Request(input, CurrentUserId, ct));

    [WriteScope("stock")]
    [HttpPost("orders/{id:int}/close"), Authorize(Roles = Store)]
    public async Task<IActionResult> Close(int id, CloseInput input, CancellationToken ct) =>
        Success(await service.Close(id, input, CurrentUserId, ct));

    [WriteScope("sales")]
    [HttpPost("customers"), Authorize(Roles = Store)]
    public async Task<IActionResult> Customer(CustomerInput input, CancellationToken ct) =>
        Success(await service.Customer(input, CurrentUserId, ct));

    [WriteScope("sales")]
    [HttpPost("sales"), Authorize(Roles = Store)]
    public async Task<IActionResult> Sale(SaleInput input, CancellationToken ct) =>
        Success(await service.Sell(input, CurrentUserId, ct));

    [WriteScope("release")]
    [HttpPost("lots/{id:int}/extend"), Authorize(Roles = "QualityManager,SuperAdmin")]
    public async Task<IActionResult> Extend(int id, ExtensionInput input, CancellationToken ct) =>
        Success(await service.Extend(id, input, CurrentUserId, ct));

    [WriteScope("schedule")]
    [HttpPost("products"), Authorize(Roles = "ProductionManager,SuperAdmin")]
    public async Task<IActionResult> Product(ProductInput input, CancellationToken ct) =>
        Success(await service.Product(input, CurrentUserId, ct));
}
