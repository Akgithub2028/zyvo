# Start or update the Docker Compose install. The WSL installer is infra/install.ps1.
[CmdletBinding()]
param(
    [ValidateSet('install','start','stop','pause','status')] [string]$Action = 'install',
    [ValidateSet('lan', 'public', 'tunnel')] [string]$Mode,
    [string]$Domain,
    [switch]$Build,
    [switch]$KeepAwake,
    [switch]$MonitorSleep,
    [switch]$NoDesktopAlerts,
    [switch]$Offline
)
$ErrorActionPreference = 'Stop'
if ($Build -and $Offline) { throw 'Choose either -Build or -Offline.' }

function Invoke-ZyvoDocker {
    & docker @args
    if ($LASTEXITCODE -ne 0) { throw "Docker failed (exit $LASTEXITCODE). Check the output above." }
}

function Invoke-ZyvoControl([string]$Operation) {
    Get-Content -Raw -LiteralPath infra/docker/control.mjs | docker compose -f compose.yaml --env-file zyvo.env run --rm -T --no-deps --pull never --entrypoint node api --input-type=module - $Operation
    if ($LASTEXITCODE -ne 0) { throw "Could not $Operation Zyvo workloads." }
}

function Start-ZyvoDesktopAlerts {
    if ($NoDesktopAlerts -or $env:OS -ne 'Windows_NT' -or $env:DOCKER_HOST) { return }
    try {
        if ((docker context show) -ne 'desktop-linux') { return }
        $id = Invoke-ZyvoDocker compose -f compose.yaml --env-file zyvo.env ps -q api
        if ($id -notmatch '^[a-f0-9]{12,64}$') { return }
        $status = docker desktop status --format json 2>$null
        if ($LASTEXITCODE -ne 0 -or ($status | ConvertFrom-Json).Status -ne 'running') { return }
        $helper = Join-Path $PSScriptRoot 'infra\docker\desktop.ps1'
        $engine = if ($PSVersionTable.PSEdition -eq 'Core') { 'pwsh.exe' } else { 'powershell.exe' }
        Start-Process -FilePath (Join-Path $PSHOME $engine) -WindowStyle Hidden -WorkingDirectory $PSHOME -ArgumentList @(
            '-NoProfile', '-NonInteractive', '-File', ('"' + $helper + '"'), '-Container', $id
        )
        Write-Host 'Windows alerts are enabled for Docker Desktop pauses.'
    } catch { Write-Warning "Could not start Docker Desktop alerts. $_" }
}

# Restore the calling terminal's environment even when Compose fails.
$saved = @{}
Push-Location -LiteralPath $PSScriptRoot
try {
    foreach ($name in 'ZYVO_LOCAL_PORT','ZYVO_MODE','ZYVO_BASE_DOMAIN','ZYVO_HTTP_PORT','ZYVO_HTTPS_PORT','ZYVO_IMAGE','ZYVO_VERSION','ZYVO_JANITOR_INTERVAL_HOURS','ZYVO_BUILD_CONCURRENCY','ZYVO_BUILD_CPUS','ZYVO_BUILD_MEMORY_MB') {
        $saved[$name] = [Environment]::GetEnvironmentVariable($name)
        [Environment]::SetEnvironmentVariable($name, $null)
    }

    $fresh = -not (Test-Path -LiteralPath zyvo.env)
    if ($Action -ne 'install' -and $fresh) { throw 'Run .\install.ps1 first.' }
    if ($Action -eq 'status') {
        Invoke-ZyvoDocker compose -f compose.yaml --env-file zyvo.env ps -a
        Invoke-ZyvoControl status
        return
    }
    if ($Action -in 'stop','pause') {
        Invoke-ZyvoControl check
        if ($Action -eq 'pause') {
            $result = Get-Content -Raw -LiteralPath infra/docker/pause.mjs | docker compose -f compose.yaml --env-file zyvo.env exec -T api node --input-type=module -
            if ($LASTEXITCODE -ne 0) { throw 'Could not warn dashboard users. Hosting was left running.' }
            if ($result -isnot [string] -or $result -cne 'ready') { Write-Host 'Pause cancelled.'; return }
        }
        Invoke-ZyvoDocker compose -f compose.yaml --env-file zyvo.env stop
        Invoke-ZyvoControl stop
        return
    }
    $file = if ($fresh) { 'infra/docker/zyvo.env.example' } else { 'zyvo.env' }
    $settings = @{}
    foreach ($line in Get-Content -LiteralPath $file) {
        if ($line -cmatch '^(ZYVO_MODE|ZYVO_BASE_DOMAIN|ZYVO_HTTP_PORT|ZYVO_HTTPS_PORT|ZYVO_LOCAL_PORT)=(.*)$') {
            $settings[$Matches[1]] = $Matches[2]
        }
    }
    if ($fresh) {
        # The Caddy container keeps the previous settings even when stopped.
        $caddy = Invoke-ZyvoDocker compose -f compose.yaml --env-file $file ps -aq caddy
        if ($caddy) {
            $previous = (Invoke-ZyvoDocker inspect $caddy | ConvertFrom-Json)[0]
            $localContainer = Invoke-ZyvoDocker compose -f compose.yaml --env-file $file ps -aq local
            if ($localContainer) {
                $previousLocal = (Invoke-ZyvoDocker inspect $localContainer | ConvertFrom-Json)[0]
                $settings.ZYVO_LOCAL_PORT = $previousLocal.HostConfig.PortBindings.'4080/tcp'[0].HostPort
            }
            $settings.Remove('ZYVO_MODE')
            $settings.Remove('ZYVO_BASE_DOMAIN')
            foreach ($line in $previous.Config.Env) {
                if ($line -cmatch '^(ZYVO_MODE|ZYVO_BASE_DOMAIN)=(.*)$') {
                    $settings[$Matches[1]] = $Matches[2]
                }
            }
            $settings.ZYVO_HTTP_PORT = $previous.HostConfig.PortBindings.'80/tcp'[0].HostPort
            $settings.ZYVO_HTTPS_PORT = $previous.HostConfig.PortBindings.'443/tcp'[0].HostPort
        }
        if ($Mode) { $settings.ZYVO_MODE = $Mode.ToLowerInvariant() }
        if ($Domain) { $settings.ZYVO_BASE_DOMAIN = $Domain }
    } elseif (($Mode -and $Mode -ne $settings.ZYVO_MODE) -or ($Domain -and $Domain -cne $settings.ZYVO_BASE_DOMAIN)) {
        throw 'Edit zyvo.env to change mode or domain.'
    }

    if ($settings.ZYVO_MODE -cnotin 'lan','public','tunnel') { throw 'ZYVO_MODE must be lan, public or tunnel.' }
    if ($settings.ZYVO_BASE_DOMAIN -cnotmatch '\A[a-z0-9]+(-+[a-z0-9]+)*(\.[a-z0-9]+(-+[a-z0-9]+)*)*\z') {
        throw 'Use a lowercase hostname without a scheme or port.'
    }
    if ($settings.ZYVO_MODE -ne 'lan' -and $settings.ZYVO_BASE_DOMAIN -notmatch '\.') {
        throw 'Set a full domain for public or tunnel mode.'
    }
    if (-not $settings.ZYVO_LOCAL_PORT) { $settings.ZYVO_LOCAL_PORT = '4080' }
    if ($settings.ZYVO_LOCAL_PORT -in '80', $settings.ZYVO_HTTP_PORT, $settings.ZYVO_HTTPS_PORT) {
        throw 'Use a separate local dashboard port other than 80.'
    }
    foreach ($port in $settings.ZYVO_HTTP_PORT, $settings.ZYVO_HTTPS_PORT, $settings.ZYVO_LOCAL_PORT) {
        if ($port -notmatch '\A[1-9][0-9]{0,4}\z' -or [int]$port -gt 65535) { throw 'Use ports from 1 to 65535.' }
    }
    if ($fresh) {
        $lines = foreach ($line in Get-Content -LiteralPath $file) {
            if ($line -cmatch '^(ZYVO_MODE|ZYVO_BASE_DOMAIN|ZYVO_HTTP_PORT|ZYVO_HTTPS_PORT|ZYVO_LOCAL_PORT)=') { $Matches[1] + '=' + $settings[$Matches[1]] }
            else { $line }
        }
        New-Item -Path zyvo.env -ItemType File -Value ($lines -join [Environment]::NewLine) | Out-Null
        Write-Host 'Saved settings in zyvo.env'
    }

    if ($Action -eq 'start') {
        Invoke-ZyvoControl resume
        if (-not $Build) { $Offline = $true }
    }
    if ($Build) { Invoke-ZyvoDocker compose -f compose.yaml --env-file zyvo.env build api caddy }
    $options = if ($Build) { '--no-build' } elseif ($Offline) { '--no-build','--pull','never' } else { '--no-build','--pull','always' }
    Invoke-ZyvoDocker compose -f compose.yaml --env-file zyvo.env up -d --wait @options
    if ($Action -eq 'install') {
        Get-Content -Raw -LiteralPath infra/docker/control.mjs | docker compose -f compose.yaml --env-file zyvo.env exec -T api node --input-type=module - resume
        if ($LASTEXITCODE -ne 0) { throw 'Could not resume Zyvo workloads.' }
    }
    Get-Content -Raw -LiteralPath infra/docker/welcome.mjs | docker compose -f compose.yaml --env-file zyvo.env exec -T api node --input-type=module
    if ($LASTEXITCODE -ne 0) { throw 'Could not read the dashboard setup status.' }
    Start-ZyvoDesktopAlerts
    if ($KeepAwake -or $MonitorSleep) { & .\infra\docker\power.ps1 -KeepAwake:$KeepAwake }
} finally {
    foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name, $saved[$name]) }
    Pop-Location
}
