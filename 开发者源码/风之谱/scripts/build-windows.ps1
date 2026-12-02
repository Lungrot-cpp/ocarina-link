param(
    [Parameter(Mandatory = $true)][string]$RuntimeDirectory,
    [Parameter(Mandatory = $true)][string]$OutputFile
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$runtime = (Resolve-Path -LiteralPath $RuntimeDirectory).Path
$output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputFile)
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$console = Join-Path $root 'web/console.html'
$source = (Get-Item -LiteralPath (Join-Path $root 'launcher/Open-Ocarina.cs')).FullName
if (!(Select-String -LiteralPath $console -SimpleMatch 'const FACTORY=' -Quiet)) {
    throw 'Build the unified console with scripts/setup-pack.mjs before packaging Windows.'
}
$temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$staging = Join-Path $temp ('OcarinaLink-build-' + [Guid]::NewGuid().ToString('N'))
$payload = Join-Path $staging 'payload'
$archive = Join-Path $staging 'payload.zip'
try {
    New-Item -ItemType Directory -Force "$payload/runtime","$payload/scripts","$payload/web" | Out-Null
    Copy-Item -LiteralPath "$runtime/node.exe","$runtime/LICENSE.txt" -Destination "$payload/runtime"
    Copy-Item -LiteralPath "$root/scripts/serve.mjs" -Destination "$payload/scripts"
    Copy-Item -LiteralPath $console -Destination "$payload/web"
    Copy-Item -LiteralPath "$root/LICENSE","$root/THIRD_PARTY.md","$root/docs/START-HERE.md" -Destination $payload
    Copy-Item -LiteralPath "$root/licenses" -Destination $payload -Recurse
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::CreateFromDirectory($payload, $archive)
    $compilerArgs = @(
        '/nologo', '/target:winexe', '/platform:x64', '/codepage:65001', '/optimize+'
        '/r:System.IO.Compression.dll', '/r:System.IO.Compression.FileSystem.dll', '/r:System.Windows.Forms.dll'
        "/resource:$archive,OcarinaLink.zip", "/out:$output", $source
    )
    & $compiler @compilerArgs
    if ($LASTEXITCODE -ne 0) { throw 'Windows launcher build failed.' }
}
finally {
    if ((Split-Path $staging -Parent) -eq $temp.TrimEnd('\') -and (Test-Path -LiteralPath $staging)) {
        Remove-Item -LiteralPath $staging -Recurse -Force
    }
}
