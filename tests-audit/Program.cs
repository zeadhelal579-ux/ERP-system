// Verify every controller's access declarations and the employee and quantity rules without SQL.
using System.Reflection;
using ERP_system.Common;
using ERP_system.Controllers;
using ERP_system.DTOs.Store;
using ERP_system.Exceptions;
using ERP_system.Validators;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;

var assertions = 0;
void Check(bool passed, string description)
{
    if (!passed) throw new InvalidOperationException(description);
    assertions++;
}
var scopes = new Dictionary<string, string[]>
{
    ["Storekeeper"] = ["stock", "staging", "sales", "dispatch"],
    ["ProductionManager"] = ["schedule", "production"],
    ["LabTech"] = ["tests"],
    ["QualityManager"] = ["release", "recall", "quarantine"],
    ["GeneralManager"] = ["rework"]
};
var routes = 0;
var writes = 0;
foreach (var controller in typeof(AuthController).Assembly.GetTypes()
             .Where(t => !t.IsAbstract && t.IsSubclassOf(typeof(ControllerBase))))
foreach (var method in controller.GetMethods().Where(m => m.GetCustomAttributes<HttpMethodAttribute>().Any()))
{
    routes++;
    var endpoint = controller.Name + "." + method.Name;
    var anonymous = method.IsDefined(typeof(AllowAnonymousAttribute)) || controller.IsDefined(typeof(AllowAnonymousAttribute));
    Check(anonymous == (endpoint == "AuthController.Login"), endpoint);
    if (anonymous) continue;
    var rules = controller.GetCustomAttributes<AuthorizeAttribute>().Concat(method.GetCustomAttributes<AuthorizeAttribute>())
        .Where(a => !string.IsNullOrEmpty(a.Roles)).ToArray();
    bool HasRole(string role) => rules.All(r => r.Roles!.Split(',').Contains(role));
    Check(rules.Length > 0 && HasRole("SuperAdmin") && !HasRole("Guest"), endpoint);
    if (controller == typeof(EmployeesController))
        Check(!scopes.Keys.Any(HasRole), endpoint);
    if (method.GetCustomAttributes<HttpMethodAttribute>().All(a => a.HttpMethods.All(h => h == "GET"))) continue;
    writes++;
    var scope = method.GetCustomAttribute<WriteScopeAttribute>()?.Scope;
    if (endpoint == "AuthController.ChangePassword")
    {
        Check(scope == "password", endpoint);
        foreach (var role in scopes.Keys)
            Check(HasRole(role) && EmployeeAccess.CanWrite(role, scope, string.Join(',', scopes[role])), endpoint);
        Check(!EmployeeAccess.CanWrite("Guest", scope, ""), endpoint);
        continue;
    }
    var adminOnly = endpoint is "AuthController.Register" or "EmployeesController.Update";
    Check(adminOnly ? scope == null : scopes.Values.Any(s => s.Contains(scope)), endpoint);
    foreach (var (role, actions) in scopes)
    {
        var expected = actions.Contains(scope);
        Check(HasRole(role) == expected, endpoint + " role " + role);
        Check(EmployeeAccess.CanWrite(role, scope, "") == expected, endpoint);
        Check(!EmployeeAccess.CanWrite(role, scope, scope), endpoint + " restricted");
    }
}
Check(routes >= 45 && writes >= 25, "Controller inventory");
Check(!EmployeeAccess.CanWrite(null, "tests", ""), "Anonymous");
Check(EmployeeAccess.Restrictions("Storekeeper", ["sales", "sales", "stock"]) == "stock,sales", "Canonical restrictions");
try { EmployeeAccess.Restrictions("GeneralManager", ["dispatch"]); throw new Exception("Foreign action allowed"); }
catch (BusinessRuleException) { assertions++; }
foreach (var sample in new[] { null, "", "short", new string('a', 24), new string('z', 129), "PASSWORD1234" })
    Check(!EmployeeAccess.StrongPassword(sample), "Password validation");
Check(EmployeeAccess.StrongPassword(Guid.NewGuid().ToString()), "Random seed");
var validator = new IssueMaterialValidator();
foreach (var q in new[] { -1m, 0m, 0.001m, 0.01m, 1000.5m })
    Check(validator.Validate(new IssueMaterialDto { QuantityToIssue = q, RequestId = Guid.NewGuid(), RawMaterialId = 1, Reason = "Production" }).IsValid == (q >= 0.01m), "Quantity " + q);
Console.WriteLine($"PASS {assertions} assertions on {routes} actions including {writes} authenticated writes");
