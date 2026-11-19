# Run in PowerShell on the RealTime Attendance computer.
# Requires Node.js 20+; vendor endpoint must be verified first.
param([string]$ApiUrl,[string]$BranchId,[string]$SgpcKey,[string]$VendorKey="")
$ErrorActionPreference = "Stop"
if (-not $ApiUrl) { $ApiUrl = Read-Host "RealTime localhost attendance JSON URL" }
if (-not $BranchId) { $BranchId = Read-Host "SGPC branch ID" }
if (-not $SgpcKey) { $SgpcKey = Read-Host "SGPC biometric API key" }
if (-not $VendorKey) { $VendorKey = Read-Host "RealTime API key (leave empty if none)" }
$uri = [uri]$ApiUrl
if ($uri.Host -notin @("127.0.0.1","localhost","::1")) { throw "Only localhost API URLs are supported" }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20+ required. Install Node.js before continuing." }
$nodeMajor = [int]((node --version).TrimStart("v").Split(".")[0])
if ($nodeMajor -lt 20) { throw "Node.js 20+ required" }
$folder = Join-Path $env:LOCALAPPDATA "SGPC-Ledger\AttendanceBridge"
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$source = Join-Path $PSScriptRoot "realtime-api-local-bridge.cjs"
if (-not (Test-Path $source)) { throw "Place realtime-api-local-bridge.cjs next to this setup script." }
Copy-Item $source (Join-Path $folder "bridge.cjs") -Force
$settings = @{
  REALTIME_API_URL=$ApiUrl; REALTIME_API_KEY=$VendorKey;
  SGPC_URL="https://www.sgpcledger.org"; SGPC_BRANCH_ID=$BranchId;
  SGPC_API_KEY=$SgpcKey
}
# DPAPI encryption binds configuration to the current Windows user.
$secret = ConvertTo-SecureString -String ($settings | ConvertTo-Json -Compress) -AsPlainText -Force
$secret | ConvertFrom-SecureString | Set-Content (Join-Path $folder "config.dpapi") -Encoding ascii
$launcher = @'
$ErrorActionPreference = "Stop"
$folder = Join-Path $env:LOCALAPPDATA "SGPC-Ledger\AttendanceBridge"
$secure = Get-Content (Join-Path $folder "config.dpapi") | ConvertTo-SecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $cfg = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) | ConvertFrom-Json }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
foreach ($property in $cfg.PSObject.Properties) { [Environment]::SetEnvironmentVariable($property.Name,[string]$property.Value,"Process") }
& node (Join-Path $folder "bridge.cjs")
'@
$launcher | Set-Content (Join-Path $folder "start.ps1") -Encoding utf8
Write-Host "Configured. Test with: powershell -NoProfile -File `"$folder\start.ps1`""
Write-Host "To auto-start, register start.ps1 in Windows Task Scheduler under this same Windows user."
