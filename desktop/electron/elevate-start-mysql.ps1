param(
  [Parameter(Mandatory = $true)][string]$StartScript,
  [Parameter(Mandatory = $true)][string]$XamppDir,
  [int]$MysqlPort = 3306
)

$ErrorActionPreference = 'Stop'

try {
  $argumentLine = "-NoProfile -ExecutionPolicy Bypass -File `"$StartScript`" -XamppDir `"$XamppDir`" -MysqlPort $MysqlPort"
  $process = Start-Process `
    -FilePath 'powershell.exe' `
    -Verb RunAs `
    -Wait `
    -PassThru `
    -WindowStyle Hidden `
    -ArgumentList $argumentLine

  exit $process.ExitCode
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 2
}
