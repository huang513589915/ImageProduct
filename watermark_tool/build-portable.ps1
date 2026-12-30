param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^\d+\.\d+\.\d+$')]
    [string]$Version
)

$ErrorActionPreference = 'Stop'
$toolRoot = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$outputRoot = Join-Path $toolRoot 'dist'
$buildRoot = Join-Path $toolRoot '.build'
$releaseName = "WatermarkTool-v$Version"
$releaseRoot = Join-Path $outputRoot $releaseName
$buildDistRoot = Join-Path $outputRoot ".build-$Version"
$workRoot = Join-Path $toolRoot ".build\pyinstaller-$Version"
$zipPath = Join-Path $outputRoot "$releaseName-win-x64.zip"
$specPath = Join-Path $toolRoot 'packaging\WatermarkTool.spec'
$versionTemplatePath = Join-Path $toolRoot 'packaging\version_info.txt.template'
$versionInfoDirectory = Join-Path $toolRoot '.build'
$versionInfoPath = Join-Path $versionInfoDirectory 'version_info.txt'
$appVersionPath = Join-Path $versionInfoDirectory 'app-version.txt'

function Assert-GeneratedTarget([string]$Target) {
    $fullTarget = [System.IO.Path]::GetFullPath($Target)
    $allowedRoots = @($outputRoot, $buildRoot) | ForEach-Object {
        [System.IO.Path]::GetFullPath($_) + [System.IO.Path]::DirectorySeparatorChar
    }
    if (-not ($allowedRoots | Where-Object { $fullTarget.StartsWith($_, [System.StringComparison]::OrdinalIgnoreCase) })) {
        throw "Refusing to modify a path outside generated output: $fullTarget"
    }
}

New-Item -ItemType Directory -Path $outputRoot -Force | Out-Null
New-Item -ItemType Directory -Path $versionInfoDirectory -Force | Out-Null

$template = Get-Content -LiteralPath $versionTemplatePath -Raw -Encoding UTF8
$tuple = @($Version.Split('.') | ForEach-Object { [int]$_ }) + @(0) -join ', '
$versionInfo = $template.Replace('@VERSION_TUPLE@', $tuple).Replace('@VERSION@', $Version)
[System.IO.File]::WriteAllText($versionInfoPath, $versionInfo, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($appVersionPath, $Version, [System.Text.UTF8Encoding]::new($false))
$env:WATERMARK_VERSION_INFO = $versionInfoPath
$env:WATERMARK_VERSION = $Version

foreach ($target in @($releaseRoot, $buildDistRoot, $workRoot, $zipPath)) {
    Assert-GeneratedTarget $target
    if (Test-Path -LiteralPath $target) {
        Remove-Item -LiteralPath $target -Recurse -Force
    }
}

$bundleOutput = Join-Path $buildDistRoot 'WatermarkTool'
$readme = Join-Path $toolRoot 'PORTABLE-README.txt'
New-Item -ItemType Directory -Path $releaseRoot -Force | Out-Null

Push-Location $toolRoot
try {
    & python -m PyInstaller --noconfirm --clean --distpath $buildDistRoot --workpath $workRoot $specPath
    if ($LASTEXITCODE -ne 0) {
        throw "PyInstaller failed with exit code $LASTEXITCODE"
    }
} finally {
    Pop-Location
}

if (-not (Test-Path -LiteralPath (Join-Path $bundleOutput 'WatermarkTool.exe'))) {
    throw "Build did not produce WatermarkTool.exe under $bundleOutput"
}
Copy-Item -LiteralPath $bundleOutput -Destination (Join-Path $releaseRoot 'WatermarkTool') -Recurse
Copy-Item -LiteralPath $readme -Destination (Join-Path $releaseRoot 'README.txt')
Compress-Archive -LiteralPath $releaseRoot -DestinationPath $zipPath -CompressionLevel Optimal

foreach ($target in @($buildDistRoot, $workRoot)) {
    Assert-GeneratedTarget $target
    if (Test-Path -LiteralPath $target) {
        Remove-Item -LiteralPath $target -Recurse -Force
    }
}

Write-Host "Portable release created: $zipPath"
Write-Host "Extract $releaseName and run WatermarkTool\WatermarkTool.exe."
