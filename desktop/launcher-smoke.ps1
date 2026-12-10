param([string]$Launcher = (Join-Path $PSScriptRoot '.cache/RPCC-Launcher.exe'))
$ErrorActionPreference = 'Stop'
$tempBase = [IO.Path]::GetTempPath()
$root = Join-Path $tempBase ('rpcc-launcher-test-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
try {
  $runtime = Join-Path $root 'app-1.2.0-modern-x64/runtime'
  New-Item -ItemType Directory -Path $runtime -Force | Out-Null
  Copy-Item -LiteralPath $Launcher -Destination $root
  $active = Join-Path $root 'active.txt'
  $previous = Join-Path $root 'previous.txt'
  $marker = Join-Path $runtime 'launcher-ok'
  $target = Join-Path $runtime 'RPCC-SYS.exe'
  $source = 'public class RpccStub { public static void Main() { System.IO.File.WriteAllText("launcher-ok", "ok"); } }'
  Add-Type -TypeDefinition $source -OutputAssembly $target -OutputType WindowsApplication
  Set-Content -LiteralPath $active -Value 'app-1.2.0-modern-x64' -NoNewline -Encoding Ascii
  $run = Start-Process -FilePath (Join-Path $root 'RPCC-Launcher.exe') -PassThru -Wait -WindowStyle Hidden
  if ($run.ExitCode -ne 0 -or !(Test-Path -LiteralPath $marker)) { throw 'O atalho não abriu a versão ativa.' }
  Remove-Item -LiteralPath $marker
  Set-Content -LiteralPath $previous -Value 'app-1.2.0-modern-x64' -NoNewline -Encoding Ascii
  Set-Content -LiteralPath $active -Value 'app-1.3.0-modern-x64' -NoNewline -Encoding Ascii
  $run = Start-Process -FilePath (Join-Path $root 'RPCC-Launcher.exe') -PassThru -Wait -WindowStyle Hidden
  if ($run.ExitCode -ne 0 -or !(Test-Path -LiteralPath $marker)) { throw 'O atalho não abriu a versão anterior.' }
  Write-Output 'Atalho nativo: abriu a versão ativa e recuperou a anterior quando a nova estava ausente.'
} finally {
  $resolved = (Resolve-Path -LiteralPath $root).Path
  $tempResolved = (Resolve-Path -LiteralPath $tempBase).Path.TrimEnd('\')
  if ((Split-Path $resolved -Parent) -eq $tempResolved -and (Split-Path $resolved -Leaf) -match '^rpcc-launcher-test-[a-f0-9]{32}$') {
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
}
