using MediaScheduler.Api.Services;

namespace MediaScheduler.Api.Tests;

public class TemporaryPasswordGeneratorTests
{
    [Fact]
    public void GeneratedPasswordMeetsIdentityPasswordRequirements()
    {
        var password = TemporaryPasswordGenerator.Generate();

        Assert.Equal(10, password.Length);
        Assert.Contains(password, char.IsLower);
        Assert.Contains(password, char.IsUpper);
        Assert.Contains(password, char.IsDigit);
        Assert.Contains(password, character => !char.IsLetterOrDigit(character));
    }
}
