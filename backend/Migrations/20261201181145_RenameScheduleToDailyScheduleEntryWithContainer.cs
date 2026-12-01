using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class RenameScheduleToDailyScheduleEntryWithContainer : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Approvals_Schedules_ScheduleId",
                table: "Approvals");

            migrationBuilder.DropTable(
                name: "SchedulePersonnel");

            migrationBuilder.DropTable(
                name: "ScheduleRevisions");

            migrationBuilder.DropTable(
                name: "Schedules");

            migrationBuilder.CreateTable(
                name: "DailyScheduleEntries",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    SerialNumber = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    ContainerId = table.Column<int>(type: "integer", nullable: true),
                    ProgramId = table.Column<int>(type: "integer", nullable: false),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    StartTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    EndTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Status = table.Column<string>(type: "text", nullable: false),
                    StatusComment = table.Column<string>(type: "text", nullable: true),
                    WorkContent = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    EthiopianDate = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    PreparedBy = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    OwnerUserId = table.Column<string>(type: "text", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    LastUpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DailyScheduleEntries", x => x.Id);
                    table.CheckConstraint("CK_DailyScheduleEntries_ValidTime", "\"StartTime\" < \"EndTime\"");
                    table.ForeignKey(
                        name: "FK_DailyScheduleEntries_AspNetUsers_OwnerUserId",
                        column: x => x.OwnerUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_DailyScheduleEntries_Locations_LocationId",
                        column: x => x.LocationId,
                        principalTable: "Locations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_DailyScheduleEntries_MediaPrograms_ProgramId",
                        column: x => x.ProgramId,
                        principalTable: "MediaPrograms",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_DailyScheduleEntries_ScheduleDateContainers_ContainerId",
                        column: x => x.ContainerId,
                        principalTable: "ScheduleDateContainers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DailyScheduleEntryPersonnel",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    DailyScheduleEntryId = table.Column<int>(type: "integer", nullable: false),
                    EmployeeRoleAssignmentId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DailyScheduleEntryPersonnel", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DailyScheduleEntryPersonnel_DailyScheduleEntries_DailySched~",
                        column: x => x.DailyScheduleEntryId,
                        principalTable: "DailyScheduleEntries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_DailyScheduleEntryPersonnel_EmployeeRoleAssignments_Employe~",
                        column: x => x.EmployeeRoleAssignmentId,
                        principalTable: "EmployeeRoleAssignments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DailyScheduleEntryRevisions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    DailyScheduleEntryId = table.Column<int>(type: "integer", nullable: false),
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
                    table.PrimaryKey("PK_DailyScheduleEntryRevisions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DailyScheduleEntryRevisions_DailyScheduleEntries_DailySched~",
                        column: x => x.DailyScheduleEntryId,
                        principalTable: "DailyScheduleEntries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DailyScheduleEntries_ContainerId",
                table: "DailyScheduleEntries",
                column: "ContainerId");

            migrationBuilder.CreateIndex(
                name: "IX_DailyScheduleEntries_LocationId_StartTime_EndTime",
                table: "DailyScheduleEntries",
                columns: new[] { "LocationId", "StartTime", "EndTime" });

            migrationBuilder.CreateIndex(
                name: "IX_DailyScheduleEntries_OwnerUserId",
                table: "DailyScheduleEntries",
                column: "OwnerUserId");

            migrationBuilder.CreateIndex(
                name: "IX_DailyScheduleEntries_ProgramId",
                table: "DailyScheduleEntries",
                column: "ProgramId");

            migrationBuilder.CreateIndex(
                name: "IX_DailyScheduleEntryPersonnel_DailyScheduleEntryId_EmployeeRo~",
                table: "DailyScheduleEntryPersonnel",
                columns: new[] { "DailyScheduleEntryId", "EmployeeRoleAssignmentId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DailyScheduleEntryPersonnel_EmployeeRoleAssignmentId",
                table: "DailyScheduleEntryPersonnel",
                column: "EmployeeRoleAssignmentId");

            migrationBuilder.CreateIndex(
                name: "IX_DailyScheduleEntryRevisions_DailyScheduleEntryId",
                table: "DailyScheduleEntryRevisions",
                column: "DailyScheduleEntryId");

            migrationBuilder.AddForeignKey(
                name: "FK_Approvals_DailyScheduleEntries_ScheduleId",
                table: "Approvals",
                column: "ScheduleId",
                principalTable: "DailyScheduleEntries",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Approvals_DailyScheduleEntries_ScheduleId",
                table: "Approvals");

            migrationBuilder.DropTable(
                name: "DailyScheduleEntryPersonnel");

            migrationBuilder.DropTable(
                name: "DailyScheduleEntryRevisions");

            migrationBuilder.DropTable(
                name: "DailyScheduleEntries");

            migrationBuilder.CreateTable(
                name: "Schedules",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    OwnerUserId = table.Column<string>(type: "text", nullable: true),
                    ProgramId = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    EndTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    EthiopianDate = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    LastUpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    PreparedBy = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    SerialNumber = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    StartTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Status = table.Column<string>(type: "text", nullable: false),
                    StatusComment = table.Column<string>(type: "text", nullable: true),
                    WorkContent = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Schedules", x => x.Id);
                    table.CheckConstraint("CK_Schedules_ValidTime", "\"StartTime\" < \"EndTime\"");
                    table.ForeignKey(
                        name: "FK_Schedules_AspNetUsers_OwnerUserId",
                        column: x => x.OwnerUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Schedules_Locations_LocationId",
                        column: x => x.LocationId,
                        principalTable: "Locations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Schedules_MediaPrograms_ProgramId",
                        column: x => x.ProgramId,
                        principalTable: "MediaPrograms",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SchedulePersonnel",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EmployeeRoleAssignmentId = table.Column<int>(type: "integer", nullable: false),
                    ScheduleId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SchedulePersonnel", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SchedulePersonnel_EmployeeRoleAssignments_EmployeeRoleAssig~",
                        column: x => x.EmployeeRoleAssignmentId,
                        principalTable: "EmployeeRoleAssignments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_SchedulePersonnel_Schedules_ScheduleId",
                        column: x => x.ScheduleId,
                        principalTable: "Schedules",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ScheduleRevisions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ScheduleId = table.Column<int>(type: "integer", nullable: false),
                    ChangeReason = table.Column<string>(type: "text", nullable: true),
                    ChangedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ChangedBy = table.Column<string>(type: "text", nullable: false),
                    NewEndTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    NewEthiopianDate = table.Column<string>(type: "text", nullable: true),
                    NewLocationId = table.Column<int>(type: "integer", nullable: true),
                    NewPreparedBy = table.Column<string>(type: "text", nullable: true),
                    NewProgramId = table.Column<int>(type: "integer", nullable: true),
                    NewSerialNumber = table.Column<string>(type: "text", nullable: true),
                    NewStartTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    NewStatus = table.Column<int>(type: "integer", nullable: true),
                    NewWorkContent = table.Column<string>(type: "text", nullable: true),
                    PreviousEndTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    PreviousEthiopianDate = table.Column<string>(type: "text", nullable: true),
                    PreviousLocationId = table.Column<int>(type: "integer", nullable: true),
                    PreviousPreparedBy = table.Column<string>(type: "text", nullable: true),
                    PreviousProgramId = table.Column<int>(type: "integer", nullable: true),
                    PreviousSerialNumber = table.Column<string>(type: "text", nullable: true),
                    PreviousStartTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    PreviousStatus = table.Column<int>(type: "integer", nullable: true),
                    PreviousWorkContent = table.Column<string>(type: "text", nullable: true)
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
                name: "IX_SchedulePersonnel_EmployeeRoleAssignmentId",
                table: "SchedulePersonnel",
                column: "EmployeeRoleAssignmentId");

            migrationBuilder.CreateIndex(
                name: "IX_SchedulePersonnel_ScheduleId_EmployeeRoleAssignmentId",
                table: "SchedulePersonnel",
                columns: new[] { "ScheduleId", "EmployeeRoleAssignmentId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ScheduleRevisions_ScheduleId",
                table: "ScheduleRevisions",
                column: "ScheduleId");

            migrationBuilder.CreateIndex(
                name: "IX_Schedules_LocationId_StartTime_EndTime",
                table: "Schedules",
                columns: new[] { "LocationId", "StartTime", "EndTime" });

            migrationBuilder.CreateIndex(
                name: "IX_Schedules_OwnerUserId",
                table: "Schedules",
                column: "OwnerUserId");

            migrationBuilder.CreateIndex(
                name: "IX_Schedules_ProgramId",
                table: "Schedules",
                column: "ProgramId");

            migrationBuilder.AddForeignKey(
                name: "FK_Approvals_Schedules_ScheduleId",
                table: "Approvals",
                column: "ScheduleId",
                principalTable: "Schedules",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
