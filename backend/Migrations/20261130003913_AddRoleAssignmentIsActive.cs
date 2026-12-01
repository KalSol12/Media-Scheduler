using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddRoleAssignmentIsActive : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsActive",
                table: "EmployeeRoleAssignments",
                type: "boolean",
                nullable: false,
                defaultValue: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IsActive",
                table: "EmployeeRoleAssignments");
        }
    }
}
