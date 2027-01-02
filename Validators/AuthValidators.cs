using ERP_system.DTOs.Auth;
using FluentValidation;
using ERP_system.Common;

namespace ERP_system.Validators
{
    public class LoginRequestValidator : AbstractValidator<LoginRequestDto>
    {
        public LoginRequestValidator()
        {
            RuleFor(x => x.Username).MaximumLength(50).NotEmpty().WithMessage("اسم المستخدم مطلوب");
            RuleFor(x => x.Password).MaximumLength(256).NotEmpty().WithMessage("كلمة المرور مطلوبة");
        }
    }

    public class RegisterRequestValidator : AbstractValidator<RegisterRequestDto>
    {
        public RegisterRequestValidator()
        {
            RuleFor(x => x.FullName).NotEmpty().WithMessage("الاسم الكامل مطلوب").MaximumLength(100);
            RuleFor(x => x.Username).NotEmpty().WithMessage("اسم المستخدم مطلوب").MaximumLength(50);
            RuleFor(x => x.Password).Must(EmployeeAccess.StrongPassword).WithMessage("استخدم 12 إلى 128 حرفًا واختر كلمة مرور غير شائعة");
            RuleFor(x => x.RoleId).GreaterThan(0).WithMessage("الدور مطلوب");
        }
    }
}
