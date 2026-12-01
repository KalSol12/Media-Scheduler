# MediaScheduler — Project Guide

ASP.NET Core 10 backend + React 19/TypeScript/Vite frontend for an Ethiopian media scheduling system.

## Layout

- `backend/MediaScheduler.Api` — .NET 10 Web API, EF Core 10, Npgsql (PostgreSQL), JWT auth, Swashbuckle
- `frontend/media-scheduler-ui` — React 19 + TS + Vite 8 + Tailwind v4
- `tests/MediaScheduler.Api.Tests` — xUnit tests (Ethiopian calendar, conflict detection via EF InMemory)

## Run

- Backend: `cd backend/MediaScheduler.Api && dotnet run` → http://localhost:5003 (Swagger at `/swagger`)
- Frontend: `cd frontend/media-scheduler-ui && npm run dev` → http://localhost:5173
- Default admin login: `admin@mediascheduler.local` / `Admin@123`

## Test / Verify

- Backend build: `dotnet build backend/MediaScheduler.Api`
- Tests: `dotnet test tests/MediaScheduler.Api.Tests` (currently 17 tests)
- Frontend typecheck: `cd frontend/media-scheduler-ui && npx tsc --noEmit`
- Migrations: `dotnet ef migrations add <Name>` then `dotnet ef database update`
  (run from `backend/MediaScheduler.Api`)

## Gotchas

- A running `dotnet run` instance locks `bin\Debug\net10.0\MediaScheduler.Api.exe` — stop it (Ctrl+C) before building or testing.
- `Schedule.PreparedBy` is required; `Schedule.EthiopianDate` auto-computes from StartTime if blank.
- Conflict detection (`Services/ConflictDetectionService.cs`) reserves resources for Pending/Approved schedules only; adjacent times are allowed.
- Approving an already-Approved schedule edit auto-resets status to Pending.
- Rejections require comments (server-enforced).

## Production checklist

- Set `Jwt__Key` environment variable (32+ char random secret). The fallback key in `Program.cs` is dev-only.
- Move the PostgreSQL password out of `appsettings.json` — use environment variable `ConnectionStrings__DefaultConnection` or .NET user-secrets.
- Apply migrations on deploy: `dotnet ef database update`.
- Serve the frontend build (`npm run build` → static files) behind the API or a reverse proxy; update the API base URL in `frontend/media-scheduler-ui/src/api/client.ts` if not same-origin.
- CORS currently allows only `http://localhost:5173` (Program.cs) — add the production origin before deploying.
- Change the seeded admin password after first login.
