using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddScheduleAdditionalFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "EthiopianDate",
                table: "Schedules",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "LastUpdatedAt",
                table: "Schedules",
                type: "timestamp with time zone",
                nullable: false,
                defaultValue: new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified));

            migrationBuilder.AddColumn<string>(
                name: "PreparedBy",
                table: "Schedules",
                type: "character varying(150)",
                maxLength: 150,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "SerialNumber",
                table: "Schedules",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "WorkContent",
                table: "Schedules",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EthiopianDate",
                table: "Schedules");

            migrationBuilder.DropColumn(
                name: "LastUpdatedAt",
                table: "Schedules");

            migrationBuilder.DropColumn(
                name: "PreparedBy",
                table: "Schedules");

            migrationBuilder.DropColumn(
                name: "SerialNumber",
                table: "Schedules");

            migrationBuilder.DropColumn(
                name: "WorkContent",
                table: "Schedules");
        }
    }
}
