param(
    [switch]$Mock
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if ($Mock) {
    $env:MOCK_ENGINE = "1"
    Write-Host "Starting AI Chat Agent in MOCK_ENGINE=1 mode..." -ForegroundColor Yellow
} else {
    Remove-Item Env:\MOCK_ENGINE -ErrorAction SilentlyContinue
    Write-Host "Starting AI Chat Agent in Codex SDK mode..." -ForegroundColor Cyan
}

Set-Location $Root
pnpm dev
