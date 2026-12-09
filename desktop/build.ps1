param(
  [string]$MakeNsis = 'makensis.exe',
  [string]$SignTool = 'signtool.exe',
  [string]$CertificateThumbprint = '',
  [switch]$LocalTest
)

$ErrorActionPreference = 'Stop'
if (!$CertificateThumbprint -and !$LocalTest) { throw 'Informe o certificado de assinatura ou use -LocalTest apenas para validação.' }
$root = $PSScriptRoot
$version = (Get-Content -Raw (Join-Path $root 'app/package.json') | ConvertFrom-Json).version
$outDir = Join-Path $root 'out'
$cacheDir = Join-Path $root '.cache'
$payloadRoot = Join-Path $cacheDir 'payloads'
$appRoot = Join-Path $cacheDir 'application'
$installer = Join-Path $outDir 'RPCC-SYS-Desktop-Setup.exe'
if ($LocalTest -and !$CertificateThumbprint) { $installer = Join-Path $outDir 'RPCC-SYS-Desktop-Setup-LOCAL.exe' }
$runtimes = @(
  @{ Target='win7-x86'; Version='22.3.27'; Arch='ia32'; Hash='1119ac7112590cb9c10a8c9b0bb5be65c0e11648a4f1311e6b7a5a00e497c2ce' },
  @{ Target='win7-x64'; Version='22.3.27'; Arch='x64'; Hash='ad723ed7dad32f9459f7a9de1fd6d718cf713c4809c2431503bea62ce8f786e6' },
  @{ Target='modern-x64'; Version='45.6.2'; Arch='x64'; Hash='0aa6bf239dec143cff672ff7e86ff8c1d4ff27b6539f604758d0607403905290' },
  @{ Target='modern-arm64'; Version='45.6.2'; Arch='arm64'; Hash='504b744c8cdadc3360917e2bfd12e40f24fc92a576e59249d58f0c189513d4d7' }
)

Get-Command $MakeNsis -ErrorAction Stop | Out-Null
if ($CertificateThumbprint) { Get-Command $SignTool -ErrorAction Stop | Out-Null }
New-Item -ItemType Directory -Force -Path $outDir,$cacheDir,$payloadRoot,$appRoot | Out-Null
Copy-Item -Path (Join-Path $root 'app/*') -Destination $appRoot -Force
Copy-Item -LiteralPath (Join-Path $root 'rpcc.png') -Destination (Join-Path $appRoot 'app.png') -Force
$png = [IO.File]::ReadAllBytes((Join-Path $appRoot 'app.png'))
$iconFile = Join-Path $appRoot 'rpcc.ico'
$icon = New-Object IO.BinaryWriter([IO.File]::Open($iconFile, [IO.FileMode]::Create))
try {
  $icon.Write([uint16]0); $icon.Write([uint16]1); $icon.Write([uint16]1)
  $icon.Write([byte]192); $icon.Write([byte]192)
  $icon.Write([uint16]0); $icon.Write([uint16]1); $icon.Write([uint16]32)
  $icon.Write([uint32]$png.Length); $icon.Write([uint32]22); $icon.Write($png)
} finally { $icon.Dispose() }
foreach ($runtime in $runtimes) {
  $file = "electron-v$($runtime.Version)-win32-$($runtime.Arch).zip"
  $archive = Join-Path $cacheDir $file
  if (!(Test-Path -LiteralPath $archive)) {
    & curl.exe -fLSs --retry 2 "https://github.com/electron/electron/releases/download/v$($runtime.Version)/$file" -o "$archive.part"
    if ($LASTEXITCODE -ne 0) { throw "Falha ao baixar $file" }
    Move-Item -LiteralPath "$archive.part" -Destination $archive -Force
  }
  if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $runtime.Hash) { throw "SHA-256 inválido: $file" }
  $target = Join-Path $payloadRoot "$($runtime.Target)/runtime"
  $stamp = Join-Path $payloadRoot "$($runtime.Target).sha256"
  if (!$LocalTest -or (Get-Content -LiteralPath $stamp -ErrorAction SilentlyContinue) -ne $runtime.Hash -or !(Test-Path -LiteralPath (Join-Path $target 'RPCC-SYS.exe'))) {
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    & tar.exe -xf $archive -C $target
    if ($LASTEXITCODE -ne 0) { throw "Falha ao extrair $file" }
    Move-Item -LiteralPath (Join-Path $target 'electron.exe') -Destination (Join-Path $target 'RPCC-SYS.exe') -Force
    Set-Content -LiteralPath $stamp -Value $runtime.Hash -Encoding Ascii
  }
}

$pending = "$installer.part"
$options = @()
if ($LocalTest -and !$CertificateThumbprint) { $options += '/DLOCAL_TEST' }
& $MakeNsis /V2 /INPUTCHARSET UTF8 @options "/DOUTPUT_EXE=$pending" "/DAPP_VERSION=$version" "/DAPP_ROOT=$appRoot" "/DPAYLOAD_ROOT=$payloadRoot" (Join-Path $root 'installer.nsi')
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $pending)) { throw 'Falha ao compilar o instalador.' }

if ($CertificateThumbprint) {
  $signArgs = @('sign', '/sha1', $CertificateThumbprint, '/fd', 'SHA256', '/tr', 'http://timestamp.digicert.com', '/td', 'SHA256')
  & $SignTool @signArgs $pending
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao assinar. Não publique o instalador.' }
  & $SignTool verify /pa $pending
  if ($LASTEXITCODE -ne 0) { throw 'Assinatura do instalador não validada.' }
} else {
  Write-Warning 'Build sem assinatura. Use apenas para validação local.'
}
Move-Item -LiteralPath $pending -Destination $installer -Force
Get-FileHash -LiteralPath $installer -Algorithm SHA256
