namespace ERP_system.DTOs.Auth
{
    public class LoginResponseDto
    {
        public string Token { get; set; } = string.Empty;
        public string FullName { get; set; } = string.Empty;
        public string Role { get; set; } = string.Empty;
        public string[] DisabledWrites { get; set; } = [];
        public int UserId { get; set; }
        public DateTime ExpiresAt { get; set; }
    }
}
