using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ERP_system.Migrations
{
    /// <inheritdoc />
    public partial class RecallCases : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsRecalled",
                table: "RawMaterials",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "RecallCount",
                table: "ProductionBatches",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "RecallCases",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RawMaterialId = table.Column<int>(type: "int", nullable: false),
                    OpenedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    OpenedById = table.Column<int>(type: "int", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    ClosedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ClosedById = table.Column<int>(type: "int", nullable: true),
                    Resolution = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RecallCases", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RecallCases_RawMaterials_RawMaterialId",
                        column: x => x.RawMaterialId,
                        principalTable: "RawMaterials",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RecallCases_Users_ClosedById",
                        column: x => x.ClosedById,
                        principalTable: "Users",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_RecallCases_Users_OpenedById",
                        column: x => x.OpenedById,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RecallRuns",
                columns: table => new
                {
                    BatchesId = table.Column<int>(type: "int", nullable: false),
                    RecallCaseId = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RecallRuns", x => new { x.BatchesId, x.RecallCaseId });
                    table.ForeignKey(
                        name: "FK_RecallRuns_ProductionBatches_BatchesId",
                        column: x => x.BatchesId,
                        principalTable: "ProductionBatches",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_RecallRuns_RecallCases_RecallCaseId",
                        column: x => x.RecallCaseId,
                        principalTable: "RecallCases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "RecallTarget",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RecallCaseId = table.Column<int>(type: "int", nullable: false),
                    Reference = table.Column<string>(type: "nvarchar(110)", maxLength: 110, nullable: false),
                    Destination = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Unit = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    ShippedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ReviewedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ReviewedById = table.Column<int>(type: "int", nullable: true),
                    Outcome = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RecallTarget", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RecallTarget_RecallCases_RecallCaseId",
                        column: x => x.RecallCaseId,
                        principalTable: "RecallCases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_RecallTarget_Users_ReviewedById",
                        column: x => x.ReviewedById,
                        principalTable: "Users",
                        principalColumn: "Id");
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_RecallCount",
                table: "ProductionBatches",
                sql: "[RecallCount] >= 0");

            migrationBuilder.CreateIndex(
                name: "IX_RecallCases_ClosedById",
                table: "RecallCases",
                column: "ClosedById");

            migrationBuilder.CreateIndex(
                name: "IX_RecallCases_OpenedById",
                table: "RecallCases",
                column: "OpenedById");

            migrationBuilder.CreateIndex(
                name: "IX_RecallCases_RawMaterialId",
                table: "RecallCases",
                column: "RawMaterialId",
                unique: true,
                filter: "[ClosedAt] IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_RecallCases_RequestId",
                table: "RecallCases",
                column: "RequestId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RecallRuns_RecallCaseId",
                table: "RecallRuns",
                column: "RecallCaseId");

            migrationBuilder.CreateIndex(
                name: "IX_RecallTarget_RecallCaseId",
                table: "RecallTarget",
                column: "RecallCaseId");

            migrationBuilder.CreateIndex(
                name: "IX_RecallTarget_ReviewedById",
                table: "RecallTarget",
                column: "ReviewedById");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "RecallRuns");

            migrationBuilder.DropTable(
                name: "RecallTarget");

            migrationBuilder.DropTable(
                name: "RecallCases");

            migrationBuilder.DropCheckConstraint(
                name: "CK_RecallCount",
                table: "ProductionBatches");

            migrationBuilder.DropColumn(
                name: "IsRecalled",
                table: "RawMaterials");

            migrationBuilder.DropColumn(
                name: "RecallCount",
                table: "ProductionBatches");
        }
    }
}
