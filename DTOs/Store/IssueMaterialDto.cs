using System.ComponentModel.DataAnnotations;

namespace ERP_system.DTOs.Store
{
    public class IssueMaterialDto
    {
        [Required, StringLength(500)] public string Reason { get; set; } = "";
        public int? OrderId { get; set; }

        public Guid? RequestId { get; set; }

        [Required]
        public int RawMaterialId { get; set; }

        [Required]
        public decimal QuantityToIssue { get; set; }
    }
}
