// Manage staff access without disclosing credential material or editing the current administrator.
using System.ComponentModel.DataAnnotations;
using ERP_system.Common;
using ERP_system.Data;
using ERP_system.Exceptions;
using ERP_system.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Controllers;

public record AccessInput(int RoleId, [Required] bool? Active, [Required, MaxLength(12)] string[] DisabledWrites,
    [Required] int? Version, [Required, StringLength(300)] string Reason);

[Route("api/v1/employees")]
[Authorize(Roles = "SuperAdmin")]
public class EmployeesController(AppDbContext db, IAuditService audit) : BaseApiController
{
    [HttpGet]
    public async Task<IActionResult> Directory(CancellationToken ct)
    {
        var roles = await db.Roles.AsNoTracking().OrderBy(r => r.Id).ToListAsync(ct);
        var employees = await db.Users.AsNoTracking().OrderBy(u => u.FullName)
            .Select(u => new { u.Id, u.Username, u.FullName, u.RoleId, Active = u.IsActive,
                Version = u.AccessVersion, u.DisabledWrites, u.CreatedAt }).ToListAsync(ct);
        var changes = await db.AuditLogs.AsNoTracking()
            .Where(e => e.Action == "Employee_Access" || e.Action == "Employee_Created" || e.Action == "Password_Changed")
            .OrderByDescending(e => e.Id).Take(100)
            .Select(e => new { e.Id, e.Action, Actor = e.User == null ? "System" : e.User.FullName, e.Timestamp, e.Details }).ToListAsync(ct);
        return Success(new { CurrentId = CurrentUserId,
            Roles = roles.Select(r => new { r.Id, Name = r.RoleName, Scopes = EmployeeAccess.Scopes(r.RoleName) }),
            Employees = employees.Select(u => new { u.Id, u.Username, u.FullName, u.RoleId, u.Active, u.Version,
                DisabledWrites = u.DisabledWrites.Split(',', StringSplitOptions.RemoveEmptyEntries), u.CreatedAt }), changes });
    }

    [HttpPost("{id:int}/access")]
    public async Task<IActionResult> Update(int id, AccessInput input, CancellationToken ct)
    {
        if (id == CurrentUserId)
            throw new ConflictException("لا يمكن تغيير صلاحيات حسابك الحالي", "SELF_ACCESS");
        var employee = await db.Users.Include(u => u.Role).SingleOrDefaultAsync(u => u.Id == id, ct)
            ?? throw NotFoundException.For("الموظف", "EMPLOYEE_NOT_FOUND");
        if (employee.AccessVersion != input.Version)
            throw new ConflictException("تم تغيير الصلاحيات. حدّث الصفحة", "STALE_ACCESS");
        var role = await db.Roles.FindAsync([input.RoleId], ct)
            ?? throw NotFoundException.For("الدور", "ROLE_NOT_FOUND");
        var disabled = EmployeeAccess.Restrictions(role.RoleName, input.DisabledWrites);
        var before = $"{employee.Role!.RoleName} · active={employee.IsActive} · disabled=[{employee.DisabledWrites}]";
        employee.IsActive = input.Active!.Value;
        employee.Role = role;
        employee.DisabledWrites = disabled;
        employee.AccessVersion++;
        await audit.LogAsync(CurrentUserId, "Employee_Access", "Employee", id.ToString(),
            $"{employee.Username} · {before} → {role.RoleName} · active={employee.IsActive} · disabled=[{disabled}] · {input.Reason.Trim()}");
        await db.SaveChangesAsync(ct);
        return Success(new { employee.Id, employee.AccessVersion });
    }
}
