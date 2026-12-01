using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace MediaScheduler.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddScheduleDateContainers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ScheduleDateContainers",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EcYear = table.Column<int>(type: "integer", nullable: false),
                    EcMonth = table.Column<int>(type: "integer", nullable: false),
                    EcDay = table.Column<int>(type: "integer", nullable: false),
                    IsClosed = table.Column<bool>(type: "boolean", nullable: false),
                    ClosedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ClosedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ScheduleDateContainers", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ScheduleDateContainers_EcYear_EcMonth_EcDay",
                table: "ScheduleDateContainers",
                columns: new[] { "EcYear", "EcMonth", "EcDay" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ScheduleDateContainers");
        }
    }
}
