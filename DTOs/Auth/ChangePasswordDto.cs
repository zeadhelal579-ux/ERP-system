// Only the signed-in employee can rotate their password.
using System.ComponentModel.DataAnnotations;

namespace ERP_system.DTOs.Auth;

public class ChangePasswordDto
{
    [Required, MaxLength(256)] public string CurrentPassword { get; set; } = "";
    [Required, MaxLength(128)] public string NewPassword { get; set; } = "";
}
