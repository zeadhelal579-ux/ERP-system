using ERP_system.Models;
using Microsoft.EntityFrameworkCore;

namespace ERP_system.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
        }

        public DbSet<Role> Roles { get; set; }
        public DbSet<User> Users { get; set; }
        public DbSet<RawMaterial> RawMaterials { get; set; }
        public DbSet<Product> Products { get; set; }
        public DbSet<ProductionBatch> ProductionBatches { get; set; }
        public DbSet<LabResult> LabResults { get; set; }
        public DbSet<ScrapAndQuarantine> ScrapAndQuarantines { get; set; }
        public DbSet<ShippingLog> ShippingLogs { get; set; }
        public DbSet<AuditLog> AuditLogs { get; set; }

        public DbSet<MaterialIssue> MaterialIssues => Set<MaterialIssue>();
        public DbSet<FinishedPallet> FinishedPallets => Set<FinishedPallet>();
        public DbSet<PalletDispatch> PalletDispatches => Set<PalletDispatch>();

        public DbSet<StockOrder> StockOrders => Set<StockOrder>();
        public DbSet<Customer> Customers => Set<Customer>();
        public DbSet<MaterialSale> MaterialSales => Set<MaterialSale>();
        public DbSet<ExpiryExtension> ExpiryExtensions => Set<ExpiryExtension>();

        public DbSet<Recipe> Recipes => Set<Recipe>();
        public DbSet<WorkOrder> WorkOrders => Set<WorkOrder>();
        public DbSet<RecallCase> RecallCases => Set<RecallCase>();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            var recall = modelBuilder.Entity<RecallCase>();
            recall.HasIndex(c => c.RequestId).IsUnique();
            recall.HasIndex(c => c.RawMaterialId).IsUnique().HasFilter("[ClosedAt] IS NULL");
            recall.HasOne(c => c.Material).WithMany().OnDelete(DeleteBehavior.Restrict);
            recall.HasOne(c => c.OpenedBy).WithMany().OnDelete(DeleteBehavior.Restrict);
            recall.HasMany(c => c.Batches).WithMany().UsingEntity("RecallRuns");
            modelBuilder.Entity<ProductionBatch>().ToTable(t => t.HasCheckConstraint("CK_RecallCount", "[RecallCount] >= 0"));
            modelBuilder.Entity<ProductionBatch>().Property(b => b.TargetQty).HasPrecision(18, 2);
            modelBuilder.Entity<ProductionBatch>().Property(b => b.OutputUnit).HasMaxLength(10);
            modelBuilder.Entity<Recipe>().HasIndex(r => r.RequestId).IsUnique();
            modelBuilder.Entity<Recipe>().HasIndex(r => new { r.ProductId, r.Revision }).IsUnique();
            modelBuilder.Entity<Recipe>().HasOne(r => r.Product).WithMany().OnDelete(DeleteBehavior.Restrict);
            var work = modelBuilder.Entity<WorkOrder>();
            work.HasIndex(w => w.RequestId).IsUnique();
            work.HasIndex(w => new { w.Line, w.Date, w.Shift }).IsUnique().HasFilter("[Status] <> 'Cancelled'");
            work.HasIndex(w => w.Line).IsUnique().HasFilter("[Status] IN ('Running','Paused')");
            work.HasOne(w => w.Batch).WithOne().HasForeignKey<WorkOrder>(w => w.BatchId).OnDelete(DeleteBehavior.Restrict);
            work.HasOne(w => w.Recipe).WithMany().OnDelete(DeleteBehavior.Restrict);
            work.HasMany(w => w.Issues).WithOne().HasForeignKey(i => i.WorkOrderId).OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<LineStop>().HasIndex(s => s.WorkOrderId).IsUnique().HasFilter("[EndedAt] IS NULL");
            modelBuilder.Entity<RawMaterial>().HasIndex(m => m.ReceiptKey).IsUnique();
            modelBuilder.Entity<ScrapAndQuarantine>().HasIndex(m => m.WasteKey).IsUnique();
            modelBuilder.Entity<RawMaterial>().Property(m => m.Category).HasDefaultValue("Ingredient");
            modelBuilder.Entity<RawMaterial>().HasIndex(m => new { m.MaterialName, m.Unit, m.Category, m.PhysicalState, m.Id });
            modelBuilder.Entity<StockOrder>().HasIndex(o => o.RequestId).IsUnique();
            modelBuilder.Entity<MaterialIssue>().HasIndex(i => i.StockOrderId).IsUnique();
            modelBuilder.Entity<MaterialSale>().HasIndex(s => s.RequestId).IsUnique();
            modelBuilder.Entity<StockOrder>().ToTable(t => t.HasCheckConstraint("CK_OrderQty", "[Quantity] > 0"));
            modelBuilder.Entity<MaterialSale>().ToTable(t => t.HasCheckConstraint("CK_Sale", "[Quantity] > 0 AND [UnitPrice] > 0"));
            modelBuilder.Entity<ExpiryExtension>().HasOne(x => x.LabResult).WithMany().OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<ExpiryExtension>().HasOne(x => x.Material).WithMany().OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<MaterialSale>().HasOne(x => x.Material).WithMany().OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<MaterialSale>().HasOne(x => x.Customer).WithMany().OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<StockOrder>().HasOne(x => x.RequestedBy).WithMany().OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<RawMaterial>().HasIndex(material => material.LotCode).IsUnique();
            modelBuilder.Entity<ProductionBatch>().HasIndex(batch => batch.StartRequestId).IsUnique();
            modelBuilder.Entity<MaterialIssue>().HasIndex(issue => issue.RequestId).IsUnique();
            modelBuilder.Entity<MaterialIssue>().HasIndex(issue => new { issue.RawMaterialId, issue.BatchId });
            modelBuilder.Entity<MaterialIssue>().HasOne(issue => issue.Material).WithMany()
                .HasForeignKey(issue => issue.RawMaterialId).OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<MaterialIssue>().HasOne(issue => issue.Batch).WithMany(batch => batch.MaterialIssues)
                .HasForeignKey(issue => issue.BatchId).OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<MaterialIssue>().HasOne(issue => issue.Issuer).WithMany()
                .HasForeignKey(issue => issue.IssuedBy).OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<MaterialIssue>().ToTable(table =>
                table.HasCheckConstraint("CK_MaterialIssues_Quantity", "[Quantity] > 0"));

            modelBuilder.Entity<FinishedPallet>().HasIndex(pallet => pallet.Code).IsUnique();
            modelBuilder.Entity<FinishedPallet>().HasOne(pallet => pallet.Batch).WithMany()
                .HasForeignKey(pallet => pallet.BatchId).OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<FinishedPallet>().HasOne(pallet => pallet.Dispatch).WithMany()
                .HasForeignKey(pallet => pallet.DispatchId).OnDelete(DeleteBehavior.Restrict);
            modelBuilder.Entity<FinishedPallet>().ToTable(table =>
                table.HasCheckConstraint("CK_FinishedPallets_Quantity", "[Quantity] > 0"));
            modelBuilder.Entity<PalletDispatch>().HasIndex(dispatch => dispatch.RequestId).IsUnique();
            modelBuilder.Entity<PalletDispatch>().HasOne(dispatch => dispatch.Operator).WithMany()
                .HasForeignKey(dispatch => dispatch.ShippedBy).OnDelete(DeleteBehavior.Restrict);

            // كسر الـ Cascade المزدوج: لو اتمسح اليوزر، سجلات الشحن متتاثرش تلقائي
            modelBuilder.Entity<ShippingLog>()
                .HasOne(s => s.ShippedByUser)
                .WithMany()
                .HasForeignKey(s => s.ShippedBy)
                .OnDelete(DeleteBehavior.Restrict);

            // ==========================================================================
            // اكتشاف جديد أثناء مراجعة الـ 10 لوب (مش من ضمن جدول 4.11 الأصلي ولا تقرير
            // الترحيل): كل الـ Foreign Keys الإجبارية التانية اللي بتشاور على User أو
            // Product أو RawMaterial كانت لسه على سلوك EF Core الافتراضي (Cascade)،
            // ده بيتعارض مباشرة مع مبدأين أساسيين موثقين في 02_Project_Vision.md:
            //   - "لا شيء يُنسى ولا شيء يُحذف" (AuditLogs لازم يفضل موجود للأبد، مهما حصل)
            //   - سجل التتبع الكامل هو "قلب النظام" (ProductionBatch/LabResult ما ينفعش
            //     يتمسحوا تلقائيًا بمجرد ما اليوزر أو المنتج أو الخامة المرتبطين بيهم يتمسحوا)
            // النظام دلوقتي مفيهوش أي Endpoint بيمسح User/Product/RawMaterial فعليًا،
            // فده مش Bug شغّال دلوقتي، لكنه فخ حقيقي لو اتضاف Endpoint "حذف مستخدم" لاحقًا
            // من غير الانتباه لده، أو لو حد نفّذ DELETE يدوي على قاعدة البيانات مباشرة.
            // الحل: نفس مبدأ الإصلاح الموجود فوق بالظبط (Restrict بدل Cascade) — لو حابب
            // "تمسح" مستخدم فعليًا استخدم User.IsActive = false (موجود بالفعل)، مش حذف حقيقي.
            // ملحوظة: ده تغيير Schema (تعديل قيود الـ FK) ومحتاج Migration جديدة — راجع
            // الريبورت المرفق لأمر dotnet ef الدقيق.
            // ==========================================================================
            modelBuilder.Entity<AuditLog>()
                .HasOne(a => a.User)
                .WithMany()
                .HasForeignKey(a => a.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<LabResult>()
                .HasOne(l => l.TestedByUser)
                .WithMany()
                .HasForeignKey(l => l.TestedBy)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<ProductionBatch>()
                .HasOne(b => b.CreatedByUser)
                .WithMany()
                .HasForeignKey(b => b.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<ProductionBatch>()
                .HasOne(b => b.Product)
                .WithMany()
                .HasForeignKey(b => b.ProductId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<ProductionBatch>()
                .HasOne(b => b.RawMaterial)
                .WithMany()
                .HasForeignKey(b => b.RawMaterialId)
                .OnDelete(DeleteBehavior.Restrict);

            // ==========================================================================
            // Finding #7 (القسم 4.11): فهارس Unique كانت غير موجودة على مستوى قاعدة البيانات،
            // والاعتماد كان فقط على تحقق منطقي بالكود (يفتح الباب لتعارض تحت التزامن/الضغط).
            // دلوقتي الحماية النهائية موجودة في القاعدة نفسها، مش بس في منطق الـ Service.
            // ملاحظة: ده تغيير في الـ Schema، فمحتاج Migration جديدة — شوف README.md
            // قسم "خطوات مطلوبة منك" لأمر dotnet ef الدقيق.
            // ==========================================================================
            modelBuilder.Entity<User>()
                .HasIndex(u => u.Username)
                .IsUnique();

            modelBuilder.Entity<ProductionBatch>()
                .HasIndex(b => b.BatchNumber)
                .IsUnique();

            // ==========================================================================
            // Navigation Properties الجديدة (ProductionBatch.LabResults / .Shipment،
            // RawMaterial.LabResults) بيتم اكتشافها تلقائيًا من الـ Foreign Keys الموجودة
            // بالفعل (LabResult.BatchId, LabResult.RawMaterialId, ShippingLog.BatchId) —
            // مفيش تكوين إضافي لازم هنا لأن كل علاقة منها Foreign Key وحيد بدون لبس.
            // ==========================================================================
        }
    }
}
