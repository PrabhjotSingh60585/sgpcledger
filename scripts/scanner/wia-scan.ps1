param (
    [string]$Action = "list",
    [string]$DeviceId = "",
    [string]$OutputPath = "",
    [int]$Dpi = 200,
    [string]$ColorMode = "Color", # "Color", "Grayscale", "BlackAndWhite"
    [switch]$UseFeeder = $false
)

$ErrorActionPreference = "Stop"

function Get-WiaScanners {
    try {
        $deviceManager = New-Object -ComObject WIA.DeviceManager
        $scanners = @()
        foreach ($info in $deviceManager.DeviceInfos) {
            # DeviceType 1 = Scanner
            if ($info.Type -eq 1) {
                $scanners += [PSCustomObject]@{
                    DeviceId    = $info.DeviceId
                    Name        = $info.Properties.Item("Name").Value
                    Description = $info.Properties.Item("Description").Value
                }
            }
        }
        return $scanners
    } catch {
        return @()
    }
}

function Scan-WiaDocument {
    param (
        [string]$TargetDeviceId,
        [string]$TargetOutputPath,
        [int]$ResolutionDpi,
        [string]$TargetColorMode,
        [bool]$TargetUseFeeder
    )

    try {
        $deviceManager = New-Object -ComObject WIA.DeviceManager
        $deviceInfo = $null

        if ($TargetDeviceId) {
            foreach ($info in $deviceManager.DeviceInfos) {
                if ($info.DeviceId -eq $TargetDeviceId) {
                    $deviceInfo = $info
                    break
                }
            }
        }

        # If not found or not specified, pick the first scanner
        if (-not $deviceInfo) {
            foreach ($info in $deviceManager.DeviceInfos) {
                if ($info.Type -eq 1) {
                    $deviceInfo = $info
                    break
                }
            }
        }

        if (-not $deviceInfo) {
            Write-Output '{"success": false, "error": "No physical WIA scanner detected on this computer."}'
            return
        }

        $device = $deviceInfo.Connect()
        $item = $device.Items.Item(1)

        # 1 = Color, 2 = Grayscale, 4 = Black & White
        $wiaColor = 1
        if ($TargetColorMode -eq "Grayscale") { $wiaColor = 2 }
        elseif ($TargetColorMode -eq "BlackAndWhite") { $wiaColor = 4 }

        # Configure scanner properties
        try {
            $item.Properties.Item("6146").Value = $wiaColor       # Current Intent (Color Mode)
            $item.Properties.Item("6147").Value = $ResolutionDpi # Horizontal Resolution
            $item.Properties.Item("6148").Value = $ResolutionDpi # Vertical Resolution
        } catch {}

        # If ADF feeder requested, configure Document Handling Select (3088)
        if ($TargetUseFeeder) {
            try {
                $device.Properties.Item("3088").Value = 1 # 1 = Feeder, 2 = Flatbed
            } catch {}
        }

        # FormatID for JPEG: {B96B3CAE-0728-11D3-9D7B-0000F81EF32E}
        $wiaFormatJPEG = "{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}"
        $image = $item.Transfer($wiaFormatJPEG)

        if (-not $TargetOutputPath) {
            $tempDir = [System.IO.Path]::GetTempPath()
            $TargetOutputPath = Join-Path $tempDir "SGPC_WIA_Scan_$(Get-Date -Format 'yyyyMMdd_HHmmss').jpg"
        }

        if (Test-Path $TargetOutputPath) {
            Remove-Item $TargetOutputPath -Force
        }

        $image.SaveFile($TargetOutputPath)

        # Read base64 to return directly
        $bytes = [System.IO.File]::ReadAllBytes($TargetOutputPath)
        $base64 = [Convert]::ToBase64String($bytes)
        $dataUrl = "data:image/jpeg;base64,$base64"

        $result = [PSCustomObject]@{
            success    = $true
            filePath   = $TargetOutputPath
            dataUrl    = $dataUrl
            scanner    = $deviceInfo.Properties.Item("Name").Value
            resolution = $ResolutionDpi
            mode       = $TargetColorMode
        }

        Write-Output ($result | ConvertTo-Json -Compress)
    } catch {
        $errObj = [PSCustomObject]@{
            success = $false
            error   = $_.Exception.Message
        }
        Write-Output ($errObj | ConvertTo-Json -Compress)
    }
}

if ($Action -eq "list") {
    $scanners = Get-WiaScanners
    $json = ($scanners | ConvertTo-Json -Compress)
    if (-not $json) { $json = "[]" }
    Write-Output $json
} elseif ($Action -eq "scan") {
    Scan-WiaDocument -TargetDeviceId $DeviceId -TargetOutputPath $OutputPath -ResolutionDpi $Dpi -TargetColorMode $ColorMode -TargetUseFeeder $UseFeeder.IsPresent
}
