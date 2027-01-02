using ERP_system.DTOs.Auth;

namespace ERP_system.Services.Interfaces
{
    public interface IAuthService
    {
        /// <summary>يطلق BusinessRuleException("INVALID_CREDENTIALS", ...) لو اسم المستخدم أو الباسورد غلط</summary>
        Task<LoginResponseDto> LoginAsync(LoginRequestDto request);

        Task ChangePasswordAsync(int actor, ChangePasswordDto input);
        Task RegisterAsync(RegisterRequestDto request, int actor);
    }
}
