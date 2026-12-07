namespace MediaScheduler.Api.Dtos;

/// <summary>Contains a newly generated password shown once to an administrator.</summary>
public sealed record RegeneratePasswordResponse(string GeneratedPassword);
