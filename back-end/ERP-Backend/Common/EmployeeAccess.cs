// Limit each employee to a subset of their department's write operations.
using ERP_system.Exceptions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ERP_system.Common;

public static class EmployeeAccess
{
    public static string[] Scopes(string role) => role switch
    {
        "Storekeeper" => ["stock", "staging", "sales", "dispatch"],
        "ProductionManager" => ["schedule", "production"],
        "LabTech" => ["tests"],
        "QualityManager" => ["release", "recall", "quarantine"],
        "GeneralManager" => ["rework"],
        _ => []
    };

    public static string Restrictions(string role, string[]? disabled)
    {
        var available = Scopes(role);
        if (disabled == null || disabled.Any(s => !available.Contains(s)))
            throw new BusinessRuleException("INVALID_PERMISSIONS", "راجع صلاحيات الدور المختار");
        return string.Join(',', available.Where(disabled.Contains));
    }

    public static bool CanWrite(string? role, string? scope, string? disabled) =>
        role == "SuperAdmin" || (scope == "password" && role != null && Scopes(role).Length > 0)
        || (role != null && scope != null && Scopes(role).Contains(scope) &&
            !(disabled ?? "").Split(',').Contains(scope));

    public static bool StrongPassword(string? password) =>
        password is { Length: >= 12 and <= 128 } && !string.IsNullOrWhiteSpace(password)
        && password.Distinct().Count() >= 5
        && !new[] { "password1234", "123456789012", "qwertyuiop12", "admin1234567" }
            .Contains(password.Trim(), StringComparer.OrdinalIgnoreCase);
}

[AttributeUsage(AttributeTargets.Method)]
public sealed class WriteScopeAttribute(string scope) : Attribute
{
    public string Scope { get; } = scope;
}

public sealed class EmployeeAccessFilter : IAuthorizationFilter
{
    public void OnAuthorization(AuthorizationFilterContext context)
    {
        var http = context.HttpContext;
        if (HttpMethods.IsGet(http.Request.Method) || HttpMethods.IsHead(http.Request.Method)) return;
        if (context.ActionDescriptor.RouteValues["controller"] == "Auth" &&
            context.ActionDescriptor.RouteValues["action"] == "Login") return;

        var scope = http.GetEndpoint()?.Metadata.GetMetadata<WriteScopeAttribute>()?.Scope;
        if (!EmployeeAccess.CanWrite(http.User.GetRole(), scope, http.User.FindFirst("disabled")?.Value))
            context.Result = new ForbidResult();
    }
}
