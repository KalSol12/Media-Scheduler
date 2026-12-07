using System.Security.Cryptography;

namespace MediaScheduler.Api.Services;

public static class TemporaryPasswordGenerator
{
    private const string Lowercase = "abcdefghjkmnpqrstuvwxyz";
    private const string Uppercase = "ABCDEFGHJKMNPQRSTUVWXYZ";
    private const string Digits = "23456789";
    private const string Symbols = "!@#%";
    private const string AllCharacters = Lowercase + Uppercase + Digits + Symbols;

    public static string Generate()
    {
        var password = new char[10];
        password[0] = Pick(Lowercase);
        password[1] = Pick(Uppercase);
        password[2] = Pick(Digits);
        password[3] = Pick(Symbols);
        for (var index = 4; index < password.Length; index++)
            password[index] = Pick(AllCharacters);

        for (var index = password.Length - 1; index > 0; index--)
        {
            var swapIndex = RandomNumberGenerator.GetInt32(index + 1);
            (password[index], password[swapIndex]) =
                (password[swapIndex], password[index]);
        }

        return new string(password);
    }

    private static char Pick(string characters) =>
        characters[RandomNumberGenerator.GetInt32(characters.Length)];
}
