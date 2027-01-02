using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ERP_system.Migrations
{
    /// <inheritdoc />
    public partial class FactoryOperations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CustomerCode",
                table: "ShippingLogs",
                type: "nvarchar(30)",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "UnitPrice",
                table: "ShippingLogs",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RecordedById",
                table: "ScrapAndQuarantines",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<byte[]>(
                name: "RowVersion",
                table: "ScrapAndQuarantines",
                type: "rowversion",
                rowVersion: true,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Category",
                table: "RawMaterials",
                type: "nvarchar(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "Ingredient");

            migrationBuilder.AddColumn<string>(
                name: "Description",
                table: "RawMaterials",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ReceivedAt",
                table: "RawMaterials",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "ReceivedQuantity",
                table: "RawMaterials",
                type: "decimal(18,2)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ReceiverId",
                table: "RawMaterials",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CustomerCode",
                table: "PalletDispatches",
                type: "nvarchar(30)",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "UnitPrice",
                table: "PalletDispatches",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Reason",
                table: "MaterialIssues",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "StockOrderId",
                table: "MaterialIssues",
                type: "int",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "Customers",
                columns: table => new
                {
                    Code = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Area = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Customers", x => x.Code);
                });

            migrationBuilder.CreateTable(
                name: "ExpiryExtensions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RawMaterialId = table.Column<int>(type: "int", nullable: false),
                    PreviousExpiry = table.Column<DateTime>(type: "datetime2", nullable: false),
                    NewExpiry = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    CorrectiveAction = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    ApprovedById = table.Column<int>(type: "int", nullable: false),
                    LabResultId = table.Column<int>(type: "int", nullable: false),
                    ApprovedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExpiryExtensions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ExpiryExtensions_LabResults_LabResultId",
                        column: x => x.LabResultId,
                        principalTable: "LabResults",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ExpiryExtensions_RawMaterials_RawMaterialId",
                        column: x => x.RawMaterialId,
                        principalTable: "RawMaterials",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ExpiryExtensions_Users_ApprovedById",
                        column: x => x.ApprovedById,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "StockOrders",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    MaterialName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    SupplierName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Unit = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    RawMaterialId = table.Column<int>(type: "int", nullable: true),
                    RequestedById = table.Column<int>(type: "int", nullable: false),
                    RequestedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ClosedById = table.Column<int>(type: "int", nullable: true),
                    ClosedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Resolution = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StockOrders", x => x.Id);
                    table.CheckConstraint("CK_OrderQty", "[Quantity] > 0");
                    table.ForeignKey(
                        name: "FK_StockOrders_RawMaterials_RawMaterialId",
                        column: x => x.RawMaterialId,
                        principalTable: "RawMaterials",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_StockOrders_Users_ClosedById",
                        column: x => x.ClosedById,
                        principalTable: "Users",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_StockOrders_Users_RequestedById",
                        column: x => x.RequestedById,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MaterialSales",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RawMaterialId = table.Column<int>(type: "int", nullable: false),
                    CustomerCode = table.Column<string>(type: "nvarchar(30)", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    UnitPrice = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    SellerId = table.Column<int>(type: "int", nullable: false),
                    SoldAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MaterialSales", x => x.Id);
                    table.CheckConstraint("CK_Sale", "[Quantity] > 0 AND [UnitPrice] > 0");
                    table.ForeignKey(
                        name: "FK_MaterialSales_Customers_CustomerCode",
                        column: x => x.CustomerCode,
                        principalTable: "Customers",
                        principalColumn: "Code",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MaterialSales_RawMaterials_RawMaterialId",
                        column: x => x.RawMaterialId,
                        principalTable: "RawMaterials",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MaterialSales_Users_SellerId",
                        column: x => x.SellerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ShippingLogs_CustomerCode",
                table: "ShippingLogs",
                column: "CustomerCode");

            migrationBuilder.CreateIndex(
                name: "IX_ScrapAndQuarantines_RecordedById",
                table: "ScrapAndQuarantines",
                column: "RecordedById");

            migrationBuilder.CreateIndex(
                name: "IX_RawMaterials_MaterialName_Unit_Category_PhysicalState_Id",
                table: "RawMaterials",
                columns: new[] { "MaterialName", "Unit", "Category", "PhysicalState", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_RawMaterials_ReceiverId",
                table: "RawMaterials",
                column: "ReceiverId");

            migrationBuilder.CreateIndex(
                name: "IX_PalletDispatches_CustomerCode",
                table: "PalletDispatches",
                column: "CustomerCode");

            migrationBuilder.CreateIndex(
                name: "IX_MaterialIssues_StockOrderId",
                table: "MaterialIssues",
                column: "StockOrderId",
                unique: true,
                filter: "[StockOrderId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_ExpiryExtensions_ApprovedById",
                table: "ExpiryExtensions",
                column: "ApprovedById");

            migrationBuilder.CreateIndex(
                name: "IX_ExpiryExtensions_LabResultId",
                table: "ExpiryExtensions",
                column: "LabResultId");

            migrationBuilder.CreateIndex(
                name: "IX_ExpiryExtensions_RawMaterialId",
                table: "ExpiryExtensions",
                column: "RawMaterialId");

            migrationBuilder.CreateIndex(
                name: "IX_MaterialSales_CustomerCode",
                table: "MaterialSales",
                column: "CustomerCode");

            migrationBuilder.CreateIndex(
                name: "IX_MaterialSales_RawMaterialId",
                table: "MaterialSales",
                column: "RawMaterialId");

            migrationBuilder.CreateIndex(
                name: "IX_MaterialSales_RequestId",
                table: "MaterialSales",
                column: "RequestId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MaterialSales_SellerId",
                table: "MaterialSales",
                column: "SellerId");

            migrationBuilder.CreateIndex(
                name: "IX_StockOrders_ClosedById",
                table: "StockOrders",
                column: "ClosedById");

            migrationBuilder.CreateIndex(
                name: "IX_StockOrders_RawMaterialId",
                table: "StockOrders",
                column: "RawMaterialId");

            migrationBuilder.CreateIndex(
                name: "IX_StockOrders_RequestedById",
                table: "StockOrders",
                column: "RequestedById");

            migrationBuilder.CreateIndex(
                name: "IX_StockOrders_RequestId",
                table: "StockOrders",
                column: "RequestId",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_MaterialIssues_StockOrders_StockOrderId",
                table: "MaterialIssues",
                column: "StockOrderId",
                principalTable: "StockOrders",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_PalletDispatches_Customers_CustomerCode",
                table: "PalletDispatches",
                column: "CustomerCode",
                principalTable: "Customers",
                principalColumn: "Code");

            migrationBuilder.AddForeignKey(
                name: "FK_RawMaterials_Users_ReceiverId",
                table: "RawMaterials",
                column: "ReceiverId",
                principalTable: "Users",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_ScrapAndQuarantines_Users_RecordedById",
                table: "ScrapAndQuarantines",
                column: "RecordedById",
                principalTable: "Users",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_ShippingLogs_Customers_CustomerCode",
                table: "ShippingLogs",
                column: "CustomerCode",
                principalTable: "Customers",
                principalColumn: "Code");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_MaterialIssues_StockOrders_StockOrderId",
                table: "MaterialIssues");

            migrationBuilder.DropForeignKey(
                name: "FK_PalletDispatches_Customers_CustomerCode",
                table: "PalletDispatches");

            migrationBuilder.DropForeignKey(
                name: "FK_RawMaterials_Users_ReceiverId",
                table: "RawMaterials");

            migrationBuilder.DropForeignKey(
                name: "FK_ScrapAndQuarantines_Users_RecordedById",
                table: "ScrapAndQuarantines");

            migrationBuilder.DropForeignKey(
                name: "FK_ShippingLogs_Customers_CustomerCode",
                table: "ShippingLogs");

            migrationBuilder.DropTable(
                name: "ExpiryExtensions");

            migrationBuilder.DropTable(
                name: "MaterialSales");

            migrationBuilder.DropTable(
                name: "StockOrders");

            migrationBuilder.DropTable(
                name: "Customers");

            migrationBuilder.DropIndex(
                name: "IX_ShippingLogs_CustomerCode",
                table: "ShippingLogs");

            migrationBuilder.DropIndex(
                name: "IX_ScrapAndQuarantines_RecordedById",
                table: "ScrapAndQuarantines");

            migrationBuilder.DropIndex(
                name: "IX_RawMaterials_MaterialName_Unit_Category_PhysicalState_Id",
                table: "RawMaterials");

            migrationBuilder.DropIndex(
                name: "IX_RawMaterials_ReceiverId",
                table: "RawMaterials");

            migrationBuilder.DropIndex(
                name: "IX_PalletDispatches_CustomerCode",
                table: "PalletDispatches");

            migrationBuilder.DropIndex(
                name: "IX_MaterialIssues_StockOrderId",
                table: "MaterialIssues");

            migrationBuilder.DropColumn(
                name: "CustomerCode",
                table: "ShippingLogs");

            migrationBuilder.DropColumn(
                name: "UnitPrice",
                table: "ShippingLogs");

            migrationBuilder.DropColumn(
                name: "RecordedById",
                table: "ScrapAndQuarantines");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "ScrapAndQuarantines");

            migrationBuilder.DropColumn(
                name: "Category",
                table: "RawMaterials");

            migrationBuilder.DropColumn(
                name: "Description",
                table: "RawMaterials");

            migrationBuilder.DropColumn(
                name: "ReceivedAt",
                table: "RawMaterials");

            migrationBuilder.DropColumn(
                name: "ReceivedQuantity",
                table: "RawMaterials");

            migrationBuilder.DropColumn(
                name: "ReceiverId",
                table: "RawMaterials");

            migrationBuilder.DropColumn(
                name: "CustomerCode",
                table: "PalletDispatches");

            migrationBuilder.DropColumn(
                name: "UnitPrice",
                table: "PalletDispatches");

            migrationBuilder.DropColumn(
                name: "Reason",
                table: "MaterialIssues");

            migrationBuilder.DropColumn(
                name: "StockOrderId",
                table: "MaterialIssues");
        }
    }
}
