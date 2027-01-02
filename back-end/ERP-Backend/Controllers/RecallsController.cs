// Expose trace follow-up to managers and reserve containment decisions for quality.
using System.ComponentModel.DataAnnotations;
using ERP_system.Common;
using ERP_system.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ERP_system.Controllers;

public record OpenRecall(Guid RequestId, int MaterialId, [Required,StringLength(500)] string Reason);
public record RecallNote([Required,StringLength(500)] string Note);

[Route("api/v1/recalls")]
[Authorize(Roles = "QualityManager,GeneralManager,SuperAdmin")]
public class RecallsController(RecallService service) : BaseApiController
{
    private const string Quality = "QualityManager,SuperAdmin";

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct) => Success(await service.List(ct));

    [WriteScope("recall")]
    [HttpPost, Authorize(Roles = Quality)]
    public async Task<IActionResult> Open(OpenRecall input, CancellationToken ct) =>
        Success(await service.Open(input.RequestId, input.MaterialId, input.Reason.Trim(), CurrentUserId, ct));

    [WriteScope("recall")]
    [HttpPost("{id:int}/targets/{targetId:int}"), Authorize(Roles = Quality)]
    public async Task<IActionResult> Review(int id, int targetId, RecallNote input, CancellationToken ct) =>
        Success(await service.Record(id, targetId, input.Note.Trim(), CurrentUserId, ct));

    [WriteScope("recall")]
    [HttpPost("{id:int}/close"), Authorize(Roles = Quality)]
    public async Task<IActionResult> Close(int id, RecallNote input, CancellationToken ct) =>
        Success(await service.Record(id, null, input.Note.Trim(), CurrentUserId, ct));
}
