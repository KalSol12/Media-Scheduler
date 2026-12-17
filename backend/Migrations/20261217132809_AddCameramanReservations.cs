using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddCameramanReservations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CameramanReservations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EmployeeRoleAssignmentId = table.Column<int>(type: "integer", nullable: false),
                    EcYear = table.Column<int>(type: "integer", nullable: false),
                    EcMonth = table.Column<int>(type: "integer", nullable: false),
                    EcDay = table.Column<int>(type: "integer", nullable: false),
                    StartTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    EndTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Status = table.Column<string>(type: "text", nullable: false),
                    Notes = table.Column<string>(type: "text", nullable: true),
                    CreatedBy = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CancelledBy = table.Column<string>(type: "text", nullable: true),
                    CancelledAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    CancelReason = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CameramanReservations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CameramanReservations_EmployeeRoleAssignments_EmployeeRoleA~",
                        column: x => x.EmployeeRoleAssignmentId,
                        principalTable: "EmployeeRoleAssignments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CameramanReservations_EcYear_EcMonth_EcDay",
                table: "CameramanReservations",
                columns: new[] { "EcYear", "EcMonth", "EcDay" });

            migrationBuilder.CreateIndex(
                name: "IX_CameramanReservations_EmployeeRoleAssignmentId_EcYear_EcMon~",
                table: "CameramanReservations",
                columns: new[] { "EmployeeRoleAssignmentId", "EcYear", "EcMonth", "EcDay" },
                unique: true,
                filter: "\"Status\" = 'Active'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CameramanReservations");
        }
    }
}
