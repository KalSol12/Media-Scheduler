using System.Text.Json;
using System.Text.Json.Serialization;

namespace MediaScheduler.Api.Json;

// Npgsql maps DateTime to 'timestamp with time zone' and only accepts UTC
// values, so incoming JSON datetimes without an offset are treated as UTC.
public class UtcDateTimeJsonConverter : JsonConverter<DateTime>
{
    public override DateTime Read(
        ref Utf8JsonReader reader,
        Type typeToConvert,
        JsonSerializerOptions options)
    {
        var value = reader.GetDateTime();
        return value.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(value, DateTimeKind.Utc)
            : value.ToUniversalTime();
    }

    public override void Write(
        Utf8JsonWriter writer,
        DateTime value,
        JsonSerializerOptions options)
        => writer.WriteStringValue(value.ToUniversalTime().ToString("O"));
}
