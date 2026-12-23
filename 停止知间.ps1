$ErrorActionPreference = 'Stop'
$pidFile = Join-Path $PSScriptRoot 'data\server.pid'
if (-not (Test-Path -LiteralPath $pidFile)) { Write-Host '没有找到由启动脚本管理的服务。'; exit }
$serverPid = [int](Get-Content -LiteralPath $pidFile -Raw)
$process = Get-CimInstance Win32_Process -Filter "ProcessId=$serverPid"
$expectedPython = Join-Path $PSScriptRoot '.pyenv\Scripts\python.exe'
$expectedServer = Join-Path $PSScriptRoot 'backend\server.py'
if ($process -and $process.Name -match '^python(w)?\.exe$' -and $process.CommandLine.Contains($expectedServer)) {
    Stop-Process -Id $serverPid
    Remove-Item -LiteralPath $pidFile
    Write-Host '知间已停止，知识文件仍保存在 data 文件夹。'
} else { Write-Host '记录的进程已结束或不属于知间，未停止其他程序。' }
