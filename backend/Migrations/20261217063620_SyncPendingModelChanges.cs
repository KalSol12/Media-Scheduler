using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class SyncPendingModelChanges : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DailyScheduleEntries_MediaPrograms_ProgramId",
                table: "DailyScheduleEntries");

            migrationBuilder.AlterColumn<int>(
                name: "ProgramId",
                table: "DailyScheduleEntries",
                type: "integer",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "integer");

            migrationBuilder.AddColumn<bool>(
                name: "IsReserve",
                table: "DailyScheduleEntries",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddForeignKey(
                name: "FK_DailyScheduleEntries_MediaPrograms_ProgramId",
                table: "DailyScheduleEntries",
                column: "ProgramId",
                principalTable: "MediaPrograms",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DailyScheduleEntries_MediaPrograms_ProgramId",
                table: "DailyScheduleEntries");

            migrationBuilder.DropColumn(
                name: "IsReserve",
                table: "DailyScheduleEntries");

            migrationBuilder.AlterColumn<int>(
                name: "ProgramId",
                table: "DailyScheduleEntries",
                type: "integer",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);

            migrationBuilder.AddForeignKey(
                name: "FK_DailyScheduleEntries_MediaPrograms_ProgramId",
                table: "DailyScheduleEntries",
                column: "ProgramId",
                principalTable: "MediaPrograms",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
