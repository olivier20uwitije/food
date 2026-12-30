$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$desktopDir = Split-Path -Parent $PSScriptRoot
$source = Join-Path $desktopDir '..\frontend\public\icons\icon-512.png'
$buildDir = Join-Path $desktopDir 'build'
$assetsDir = Join-Path $desktopDir 'assets'

New-Item -ItemType Directory -Force -Path $buildDir, $assetsDir | Out-Null

$pngPath = Join-Path $assetsDir 'icon-256.png'
$icoPath = Join-Path $buildDir 'icon.ico'

$image = [System.Drawing.Image]::FromFile((Resolve-Path $source))
try {
  $bitmap = New-Object System.Drawing.Bitmap 256, 256
  try {
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
      $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $graphics.DrawImage($image, 0, 0, 256, 256)
    } finally {
      $graphics.Dispose()
    }
    $bitmap.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $bitmap.Dispose()
  }
} finally {
  $image.Dispose()
}

$pngBytes = [System.IO.File]::ReadAllBytes($pngPath)
$stream = New-Object System.IO.MemoryStream
$writer = New-Object System.IO.BinaryWriter($stream)
try {
  $writer.Write([UInt16]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]1)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]32)
  $writer.Write([UInt32]$pngBytes.Length)
  $writer.Write([UInt32]22)
  $writer.Write($pngBytes)
  [System.IO.File]::WriteAllBytes($icoPath, $stream.ToArray())
} finally {
  $writer.Dispose()
  $stream.Dispose()
}

Write-Output "Icon written to $icoPath"
Write-Output "PNG written to $pngPath"
