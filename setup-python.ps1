# Run from any directory with Windows PowerShell or PowerShell 7.
param([switch]$Installer)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
function Invoke-LuroPython {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Python setup failed with exit code $LASTEXITCODE" }
}
$runtime = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (!(Test-Path -LiteralPath $runtime)) {
    if (Get-Command py.exe -ErrorAction SilentlyContinue) {
        Invoke-LuroPython 'py.exe' @('-3','-m','venv','.venv')
    } else {
        Invoke-LuroPython 'python.exe' @('-m','venv','.venv')
    }
}
Invoke-LuroPython $runtime @('-c','import sys; assert sys.version_info >= (3,11), "Use Python 3.11 or newer"')
Invoke-LuroPython $runtime @('-m','pip','install','--only-binary=:all:','-r','requirements.txt')
Invoke-LuroPython $runtime @('-m','pip','check')
Invoke-LuroPython $runtime @('-c','import psutil, cryptography; from cryptography.hazmat.primitives import cmac')
if ($Installer) {
    $embed = Join-Path $PSScriptRoot 'build\windows-python\python.exe'
    if (!(Test-Path $embed)) { throw 'Extract Python 3.12.10 embeddable x64 in build/windows-python first. See BUILD.txt.' }
    Invoke-LuroPython $runtime @('-m','pip','install','--only-binary=:all:','--platform','win_amd64','--implementation','cp','--python-version','3.12','--abi','cp312','--no-compile','--upgrade','--target','build/windows-python/Lib/site-packages','-r','requirements.txt')
    Invoke-LuroPython $embed @('-B','-c','import psutil, cryptography; from cryptography.hazmat.primitives import cmac')
}
