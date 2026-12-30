param(
  [Parameter(Mandatory = $true)][string]$XamppDir,
  [int]$MysqlPort = 3306
)

$ErrorActionPreference = 'Stop'

function Test-TcpPort {
  param(
    [string]$HostName = '127.0.0.1',
    [int]$Port = 3306,
    [int]$TimeoutMilliseconds = 700
  )

  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $task = $client.ConnectAsync($HostName, $Port)
    if ($task.Wait($TimeoutMilliseconds) -and $client.Connected) {
      return $true
    }
    return $false
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

try {
  if (Test-TcpPort -HostName '127.0.0.1' -Port $MysqlPort) {
    Write-Output 'MySQL is already running.'
    exit 0
  }

  $service = Get-Service -ErrorAction SilentlyContinue |
    Where-Object {
      ($_.Name -match 'mysql|maria') -or ($_.DisplayName -match 'mysql|maria')
    } |
    Select-Object -First 1

  if ($service) {
    if ($service.Status -ne 'Running') {
      Write-Output "Starting Windows service $($service.Name)..."
      Start-Service -Name $service.Name
    }
  } else {
    $mysqld = Join-Path $XamppDir 'mysql\bin\mysqld.exe'
    $myIni = Join-Path $XamppDir 'mysql\bin\my.ini'

    if (-not (Test-Path -LiteralPath $mysqld)) {
      throw "mysqld.exe was not found at $mysqld"
    }
    if (-not (Test-Path -LiteralPath $myIni)) {
      throw "my.ini was not found at $myIni"
    }

    Write-Output 'Starting XAMPP mysqld...'
    Start-Process `
      -FilePath $mysqld `
      -ArgumentList @("--defaults-file=$myIni", '--standalone') `
      -WorkingDirectory (Split-Path -Parent $mysqld) `
      -WindowStyle Hidden
  }

  $deadline = (Get-Date).AddSeconds(60)
  while ((Get-Date) -lt $deadline) {
    if (Test-TcpPort -HostName '127.0.0.1' -Port $MysqlPort) {
      Write-Output 'MySQL started successfully.'
      exit 0
    }
    Start-Sleep -Milliseconds 750
  }

  throw "MySQL did not start listening on port $MysqlPort within 60 seconds."
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
