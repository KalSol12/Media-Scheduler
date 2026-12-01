FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY ["MediaScheduler.Api.csproj", "./"]
RUN dotnet restore "MediaScheduler.Api.csproj"
COPY . .
RUN dotnet publish "MediaScheduler.Api.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app/publish .
EXPOSE 8080
ENTRYPOINT ["dotnet", "MediaScheduler.Api.dll"]
