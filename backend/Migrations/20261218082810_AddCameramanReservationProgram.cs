using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddCameramanReservationProgram : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ScheduleEntryId",
                table: "CameramanReservations",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_CameramanReservations_ScheduleEntryId",
                table: "CameramanReservations",
                column: "ScheduleEntryId");

            migrationBuilder.AddForeignKey(
                name: "FK_CameramanReservations_DailyScheduleEntries_ScheduleEntryId",
                table: "CameramanReservations",
                column: "ScheduleEntryId",
                principalTable: "DailyScheduleEntries",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CameramanReservations_DailyScheduleEntries_ScheduleEntryId",
                table: "CameramanReservations");

            migrationBuilder.DropIndex(
                name: "IX_CameramanReservations_ScheduleEntryId",
                table: "CameramanReservations");

            migrationBuilder.DropColumn(
                name: "ScheduleEntryId",
                table: "CameramanReservations");
        }
    }
}
