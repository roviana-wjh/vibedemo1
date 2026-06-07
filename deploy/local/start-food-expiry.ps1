$ErrorActionPreference = "Stop"

$AppRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$DeployRoot = $PSScriptRoot
$BackendExe = Join-Path $DeployRoot "food-expiry-backend.exe"
$DatabasePath = Join-Path $DeployRoot "app.db"
$PythonFrontend = Join-Path $AppRoot "python_frontend"
$BackendUrl = "http://localhost:8081"
$FrontendUrl = "http://localhost:8501"

function Test-HttpOk {
    param([string]$Url)
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return $response.StatusCode -ge 200 -and $response.StatusCode -lt 500
    } catch {
        return $false
    }
}

function Test-PortListening {
    param([int]$Port)
    $connection = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    return $null -ne $connection
}

function Start-Backend {
    if (Test-HttpOk "$BackendUrl/api/health") {
        return
    }

    if (-not (Test-Path $BackendExe)) {
        throw "Backend executable not found: $BackendExe"
    }

    $backendCommand = @"
`$env:PORT = '8081'
`$env:DATABASE_PATH = '$DatabasePath'
Set-Location '$DeployRoot'
& '$BackendExe' *> 'backend.log'
"@

    Start-Process -FilePath "powershell" `
        -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command $backendCommand" `
        -WorkingDirectory $DeployRoot `
        -WindowStyle Hidden

    for ($i = 0; $i -lt 25; $i++) {
        if (Test-HttpOk "$BackendUrl/api/health") {
            return
        }
        Start-Sleep -Milliseconds 400
    }

    throw "Backend failed to start. Check deploy/local/backend.err.log."
}

function Start-PythonFrontend {
    if ((Test-HttpOk $FrontendUrl) -or (Test-PortListening 8501)) {
        return
    }

    $frontendCommand = @"
`$env:API_BASE_URL = '$BackendUrl'
Set-Location '$PythonFrontend'
python -m streamlit run app.py --server.address 127.0.0.1 --server.port 8501 *> '$DeployRoot\streamlit.log'
"@

    Start-Process -FilePath "powershell" `
        -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command $frontendCommand" `
        -WorkingDirectory $PythonFrontend `
        -WindowStyle Hidden

    for ($i = 0; $i -lt 35; $i++) {
        if (Test-HttpOk $FrontendUrl) {
            return
        }
        Start-Sleep -Milliseconds 400
    }

    throw "Python frontend failed to start. Check deploy/local/streamlit.err.log."
}

Start-Backend
Start-PythonFrontend
Start-Process $FrontendUrl
