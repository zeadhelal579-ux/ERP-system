// Separates warehouse custody from production scheduling and line operation.
using ERP_system.Common;
using ERP_system.DTOs;
using ERP_system.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ERP_system.Controllers;

[Route("api/v1/planning")]
[Authorize(Roles = "ProductionManager,Storekeeper,GeneralManager,SuperAdmin")]
public class PlanningController(PlanningService service) : BaseApiController
{
    private const string Production = "ProductionManager,SuperAdmin";

    [HttpGet]
    public async Task<IActionResult> Board(CancellationToken ct) => Success(await service.Board(ct));

    [WriteScope("schedule")]
    [HttpPost("recipes"), Authorize(Roles = Production)]
    public async Task<IActionResult> Publish(RecipeInput input, CancellationToken ct) =>
        Success(await service.Publish(input, CurrentUserId, ct));

    [WriteScope("schedule")]
    [HttpPost("orders"), Authorize(Roles = Production)]
    public async Task<IActionResult> Schedule(ScheduleInput input, CancellationToken ct) =>
        Success(await service.Schedule(input, CurrentUserId, ct));

    [WriteScope("staging")]
    [HttpPost("orders/{id:int}/stage"), Authorize(Roles = "Storekeeper,SuperAdmin")]
    public async Task<IActionResult> Stage(int id, TransitionInput input, CancellationToken ct) =>
        Success(await service.Apply(id, "stage", input, CurrentUserId, ct));

    [WriteScope("staging")]
    [HttpPost("orders/{id:int}/reverse"), Authorize(Roles = "Storekeeper,SuperAdmin")]
    public async Task<IActionResult> Reverse(int id, TransitionInput input, CancellationToken ct) =>
        Success(await service.Apply(id, "reverse", input, CurrentUserId, ct));

    [WriteScope("production")]
    [HttpPost("orders/{id:int}/start"), Authorize(Roles = Production)]
    public async Task<IActionResult> Start(int id, TransitionInput input, CancellationToken ct) =>
        Success(await service.Apply(id, "start", input, CurrentUserId, ct));

    [WriteScope("production")]
    [HttpPost("orders/{id:int}/cancel"), Authorize(Roles = Production)]
    public async Task<IActionResult> Cancel(int id, TransitionInput input, CancellationToken ct) =>
        Success(await service.Apply(id, "cancel", input, CurrentUserId, ct));

    [WriteScope("production")]
    [HttpPost("orders/{id:int}/pause"), Authorize(Roles = Production)]
    public async Task<IActionResult> Pause(int id, TransitionInput input, CancellationToken ct) =>
        Success(await service.Apply(id, "pause", input, CurrentUserId, ct));

    [WriteScope("production")]
    [HttpPost("orders/{id:int}/resume"), Authorize(Roles = Production)]
    public async Task<IActionResult> Resume(int id, TransitionInput input, CancellationToken ct) =>
        Success(await service.Apply(id, "resume", input, CurrentUserId, ct));
}
