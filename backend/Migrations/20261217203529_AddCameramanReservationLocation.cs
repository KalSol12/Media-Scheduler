using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddCameramanReservationLocation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "LocationId",
                table: "CameramanReservations",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_CameramanReservations_LocationId",
                table: "CameramanReservations",
                column: "LocationId");

            migrationBuilder.AddForeignKey(
                name: "FK_CameramanReservations_Locations_LocationId",
                table: "CameramanReservations",
                column: "LocationId",
                principalTable: "Locations",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CameramanReservations_Locations_LocationId",
                table: "CameramanReservations");

            migrationBuilder.DropIndex(
                name: "IX_CameramanReservations_LocationId",
                table: "CameramanReservations");

            migrationBuilder.DropColumn(
                name: "LocationId",
                table: "CameramanReservations");
        }
    }
}
