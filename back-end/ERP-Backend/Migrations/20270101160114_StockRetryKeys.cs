using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ERP_system.Migrations
{
    /// <inheritdoc />
    public partial class StockRetryKeys : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "WasteKey",
                table: "ScrapAndQuarantines",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ReceiptKey",
                table: "RawMaterials",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ScrapAndQuarantines_WasteKey",
                table: "ScrapAndQuarantines",
                column: "WasteKey",
                unique: true,
                filter: "[WasteKey] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_RawMaterials_ReceiptKey",
                table: "RawMaterials",
                column: "ReceiptKey",
                unique: true,
                filter: "[ReceiptKey] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_ScrapAndQuarantines_WasteKey",
                table: "ScrapAndQuarantines");

            migrationBuilder.DropIndex(
                name: "IX_RawMaterials_ReceiptKey",
                table: "RawMaterials");

            migrationBuilder.DropColumn(
                name: "WasteKey",
                table: "ScrapAndQuarantines");

            migrationBuilder.DropColumn(
                name: "ReceiptKey",
                table: "RawMaterials");
        }
    }
}
