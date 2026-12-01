using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddScheduleOwnerUserId : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "OwnerUserId",
                table: "Schedules",
                type: "text",
                nullable: true);

            migrationBuilder.AlterColumn<bool>(
                name: "IsActive",
                table: "EmployeeRoleAssignments",
                type: "boolean",
                nullable: false,
                defaultValue: true,
                oldClrType: typeof(bool),
                oldType: "boolean");

            migrationBuilder.CreateIndex(
                name: "IX_Schedules_OwnerUserId",
                table: "Schedules",
                column: "OwnerUserId");

            migrationBuilder.AddForeignKey(
                name: "FK_Schedules_AspNetUsers_OwnerUserId",
                table: "Schedules",
                column: "OwnerUserId",
                principalTable: "AspNetUsers",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Schedules_AspNetUsers_OwnerUserId",
                table: "Schedules");

            migrationBuilder.DropIndex(
                name: "IX_Schedules_OwnerUserId",
                table: "Schedules");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "Schedules");

            migrationBuilder.AlterColumn<bool>(
                name: "IsActive",
                table: "EmployeeRoleAssignments",
                type: "boolean",
                nullable: false,
                oldClrType: typeof(bool),
                oldType: "boolean",
                oldDefaultValue: true);
        }
    }
}
