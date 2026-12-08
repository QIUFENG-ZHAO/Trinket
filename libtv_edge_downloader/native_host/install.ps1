param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-p]{32}$')]
    [string]$ExtensionId
)

$ErrorActionPreference = 'Stop'
$hostDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$executable = Join-Path $hostDirectory 'MediaMergeHost.exe'
if (-not (Test-Path -LiteralPath $compiler)) { throw '找不到 .NET Framework C# 编译器。' }
Push-Location $hostDirectory
try {
    & $compiler /nologo /target:exe /out:MediaMergeHost.exe /reference:System.Web.Extensions.dll MediaMergeHost.cs
} finally {
    Pop-Location
}
if ($LASTEXITCODE -ne 0) { throw '本地合并程序编译失败。' }

$manifest = @{
    name = 'com.codex.media_merge'
    description = 'Download public LibTV media using FFmpeg'
    path = $executable
    type = 'stdio'
    allowed_origins = @("chrome-extension://$ExtensionId/")
} | ConvertTo-Json -Depth 3
$manifestPath = Join-Path $hostDirectory 'com.codex.media_merge.json'
[System.IO.File]::WriteAllText($manifestPath, $manifest, [System.Text.UTF8Encoding]::new($false))
$registryPath = 'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\com.codex.media_merge'
New-Item -Path $registryPath -Force | Out-Null
Set-Item -Path $registryPath -Value $manifestPath
Write-Output "已安装本地合并程序：$executable"

