using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddScheduleRevisionAndAuditLog : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AuditLogs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EntityType = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    EntityId = table.Column<int>(type: "integer", nullable: false),
                    Action = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    PerformedBy = table.Column<string>(type: "text", nullable: false),
                    Details = table.Column<string>(type: "text", nullable: true),
                    PerformedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    PreviousValues = table.Column<string>(type: "text", nullable: true),
                    NewValues = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AuditLogs", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ScheduleRevisions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ScheduleId = table.Column<int>(type: "integer", nullable: false),
                    PreviousSerialNumber = table.Column<string>(type: "text", nullable: true),
                    PreviousProgramId = table.Column<int>(type: "integer", nullable: true),
                    PreviousLocationId = table.Column<int>(type: "integer", nullable: true),
                    PreviousStartTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    PreviousEndTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    PreviousStatus = table.Column<int>(type: "integer", nullable: true),
                    PreviousWorkContent = table.Column<string>(type: "text", nullable: true),
                    PreviousEthiopianDate = table.Column<string>(type: "text", nullable: true),
                    PreviousPreparedBy = table.Column<string>(type: "text", nullable: true),
                    NewSerialNumber = table.Column<string>(type: "text", nullable: true),
                    NewProgramId = table.Column<int>(type: "integer", nullable: true),
                    NewLocationId = table.Column<int>(type: "integer", nullable: true),
                    NewStartTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    NewEndTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    NewStatus = table.Column<int>(type: "integer", nullable: true),
                    NewWorkContent = table.Column<string>(type: "text", nullable: true),
                    NewEthiopianDate = table.Column<string>(type: "text", nullable: true),
                    NewPreparedBy = table.Column<string>(type: "text", nullable: true),
                    ChangedBy = table.Column<string>(type: "text", nullable: false),
                    ChangeReason = table.Column<string>(type: "text", nullable: true),
                    ChangedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ScheduleRevisions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ScheduleRevisions_Schedules_ScheduleId",
                        column: x => x.ScheduleId,
                        principalTable: "Schedules",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AuditLogs_EntityType_EntityId_PerformedAt",
                table: "AuditLogs",
                columns: new[] { "EntityType", "EntityId", "PerformedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_ScheduleRevisions_ScheduleId",
                table: "ScheduleRevisions",
                column: "ScheduleId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AuditLogs");

            migrationBuilder.DropTable(
                name: "ScheduleRevisions");
        }
    }
}
