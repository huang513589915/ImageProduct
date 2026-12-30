param(
    [Parameter(Mandatory = $true)]
    [string]$ArchivePath
)

$ErrorActionPreference = 'Stop'
$archive = (Resolve-Path -LiteralPath $ArchivePath).Path
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("watermark-portable-smoke-" + [guid]::NewGuid().ToString('N'))
$process = $null

function Get-LocalBody([string]$Url) {
    $request = [System.Net.HttpWebRequest]::Create($Url)
    $request.Proxy = $null
    $request.Timeout = 10000
    $response = $request.GetResponse()
    try {
        $stream = $response.GetResponseStream()
        $memory = [System.IO.MemoryStream]::new()
        $stream.CopyTo($memory)
        return ,$memory.ToArray()
    } finally {
        $response.Dispose()
    }
}

try {
    Expand-Archive -LiteralPath $archive -DestinationPath $tempRoot -Force
    $executables = @(Get-ChildItem -LiteralPath $tempRoot -Filter 'WatermarkTool.exe' -File -Recurse)
    if ($executables.Count -ne 1) {
        throw "Expected one WatermarkTool.exe in the package; found $($executables.Count)."
    }
    $executable = $executables[0].FullName
    $expectedVersion = [System.IO.Path]::GetFileName($archive) -replace '^WatermarkTool-v(\d+\.\d+\.\d+)-win-x64\.zip$', '$1'
    if ($expectedVersion -notmatch '^\d+\.\d+\.\d+$') {
        throw "The package filename does not contain a supported semantic version: $archive"
    }
    $resourceVersion = (Get-Item -LiteralPath $executable).VersionInfo.FileVersion
    if ($resourceVersion -ne $expectedVersion) {
        throw "Expected embedded file version $expectedVersion; found $resourceVersion."
    }
    if (-not (Test-Path -LiteralPath (Join-Path (Split-Path -Parent $executable | Split-Path -Parent) 'README.txt'))) {
        throw 'The portable package is missing README.txt.'
    }

    $versionInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $versionInfo.FileName = $executable
    $versionInfo.Arguments = '--version'
    $versionInfo.UseShellExecute = $false
    $versionInfo.RedirectStandardOutput = $true
    $versionInfo.RedirectStandardError = $true
    $versionInfo.EnvironmentVariables['PATH'] = ''
    $versionInfo.EnvironmentVariables['SystemRoot'] = $env:SystemRoot
    $versionInfo.EnvironmentVariables['WATERMARK_OPEN_BROWSER'] = '0'
    $versionProcess = [System.Diagnostics.Process]::Start($versionInfo)
    if (-not $versionProcess.WaitForExit(15000)) {
        $versionProcess.Kill()
        throw 'The packaged executable did not report its version without Python on PATH.'
    }
    $versionText = $versionProcess.StandardOutput.ReadToEnd()
    if ($versionProcess.ExitCode -ne 0 -or $versionText.Trim() -ne "Photo Watermark Tool v$expectedVersion") {
        throw "The executable version check failed: $versionText $($versionProcess.StandardError.ReadToEnd())"
    }

    $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $startInfo.FileName = $executable
    $startInfo.WorkingDirectory = Split-Path -Parent $executable
    $startInfo.UseShellExecute = $false
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $startInfo.CreateNoWindow = $true
    $startInfo.EnvironmentVariables['PATH'] = ''
    $startInfo.EnvironmentVariables['SystemRoot'] = $env:SystemRoot
    $startInfo.EnvironmentVariables['WATERMARK_OPEN_BROWSER'] = '0'
    $process = [System.Diagnostics.Process]::Start($startInfo)
    $firstLine = $process.StandardOutput.ReadLineAsync()
    if (-not $firstLine.Wait(20000)) {
        throw 'The portable application did not start in time.'
    }
    $startup = $firstLine.Result
    if ($startup -notmatch 'http://127\.0\.0\.1:(\d+)/') {
        $errorText = $process.StandardError.ReadToEnd()
        throw "The portable application did not bind to loopback: $startup $errorText"
    }
    $baseUrl = $Matches[0]
    $port = [int]$Matches[1]
    $page = [System.Text.Encoding]::UTF8.GetString((Get-LocalBody $baseUrl))
    if ($page -notmatch '<meta charset="utf-8">') {
        throw "The packaged application page is missing or unreadable. Received $($page.Length) characters."
    }
    $template = Get-LocalBody ($baseUrl + 'assets/watermark-template.png')
    if ($template.Length -lt 8 -or $template[0] -ne 137 -or $template[1] -ne 80) {
        throw 'The fixed watermark template was not served by the package.'
    }
    $zipModule = [System.Text.Encoding]::UTF8.GetString((Get-LocalBody ($baseUrl + 'assets/vendor/fflate.browser.js')))
    if ($zipModule -notmatch 'zipSync') {
        throw 'The bundled browser ZIP module was not served by the package.'
    }
    $zipLicense = [System.Text.Encoding]::UTF8.GetString((Get-LocalBody ($baseUrl + 'assets/vendor/fflate-LICENSE.txt')))
    if ($zipLicense -notmatch 'MIT License') {
        throw 'The portable package is missing the fflate license.'
    }
    if ($baseUrl -notmatch '^http://127\.0\.0\.1:') {
        throw "The local service is not loopback-only: $baseUrl"
    }

    $process.Kill()
    if (-not $process.WaitForExit(10000)) {
        throw 'The packaged process did not exit after being closed.'
    }
    Start-Sleep -Milliseconds 300
    $portReleased = $false
    try {
        $client = [System.Net.Sockets.TcpClient]::new()
        $client.Connect('127.0.0.1', $port)
        $client.Dispose()
    } catch {
        $portReleased = $true
    }
    if (-not $portReleased) {
        throw "The application listener did not release port $port after exit."
    }

    $previousExecutable = $env:WATERMARK_SERVER_EXE
    $previousOpenBrowser = $env:WATERMARK_OPEN_BROWSER
    try {
        $env:WATERMARK_SERVER_EXE = $executable
        $env:WATERMARK_OPEN_BROWSER = '0'
        Push-Location (Split-Path -Parent $PSScriptRoot)
        try {
            & node 'tests/browser-workflow.smoke.mjs'
            if ($LASTEXITCODE -ne 0) {
                throw "The packaged browser workflow failed with exit code $LASTEXITCODE"
            }
        } finally {
            Pop-Location
        }
    } finally {
        $env:WATERMARK_SERVER_EXE = $previousExecutable
        $env:WATERMARK_OPEN_BROWSER = $previousOpenBrowser
    }

    Write-Host "PASS: portable ZIP starts without Python on PATH, serves app assets, passes single-photo and workbook browser workflows, and releases port $port on exit."
} finally {
    if ($process -and -not $process.HasExited) {
        $process.Kill()
        $process.WaitForExit(5000) | Out-Null
    }
    if (Test-Path -LiteralPath $tempRoot) {
        $resolvedTemp = [System.IO.Path]::GetFullPath($tempRoot)
        $tempBase = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
        if (-not $resolvedTemp.StartsWith($tempBase, [System.StringComparison]::OrdinalIgnoreCase)) {
            throw "Refusing to remove smoke-test path outside the temp directory: $resolvedTemp"
        }
        Remove-Item -LiteralPath $resolvedTemp -Recurse -Force
    }
}
