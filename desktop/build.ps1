param(
  [string]$MakeNsis = 'makensis.exe',
  [string]$SignTool = 'signtool.exe',
  [string]$CertificateThumbprint = '',
  [string]$KeyDirectory = (Join-Path $env:LOCALAPPDATA 'RPCCReleaseSigning'),
  [switch]$LocalTest,
  [switch]$PrepareForSigning,
  [switch]$IncludeUpdatePackages
)

$ErrorActionPreference = 'Stop'
if ($PrepareForSigning -and ($LocalTest -or $CertificateThumbprint)) {
  throw 'Use -PrepareForSigning sozinho para preparar o instalador para assinatura externa.'
}
if (!$CertificateThumbprint -and !$LocalTest -and !$PrepareForSigning) {
  throw 'Informe o certificado de assinatura, use -PrepareForSigning para assinatura externa ou -LocalTest para validação.'
}
$root = $PSScriptRoot
$version = (Get-Content -Raw (Join-Path $root 'app/package.json') | ConvertFrom-Json).version
$outDir = Join-Path $root 'out'
$cacheDir = Join-Path $root '.cache'
$payloadRoot = Join-Path $cacheDir 'payloads'
$appRoot = Join-Path $cacheDir 'application'
$publicKey = Join-Path $KeyDirectory 'update-public.pem'
$protectedKey = Join-Path $KeyDirectory 'update-private.dpapi'
$launcherExe = Join-Path $cacheDir 'RPCC-Launcher.exe'
$releaseDir = Join-Path $outDir "release-$version"
$updatesDir = Join-Path $releaseDir 'updates'
if ((!$LocalTest -or $IncludeUpdatePackages) -and !(Test-Path -LiteralPath $publicKey)) {
  throw 'Chave pública de atualizações ausente. Execute desktop/init-update-key.ps1 uma única vez.'
}
if ($IncludeUpdatePackages -and ($LocalTest -or !(Test-Path -LiteralPath $protectedKey) -or (Test-Path -LiteralPath $releaseDir))) {
  throw 'Os pacotes exigem a chave privada protegida e um diretório de release novo. Não reutilize versões já preparadas.'
}
$installer = Join-Path $outDir 'RPCC-SYS-Desktop-Setup.exe'
if ($LocalTest -and !$CertificateThumbprint) { $installer = Join-Path $outDir 'RPCC-SYS-Desktop-Setup-LOCAL.exe' }
if ($PrepareForSigning) { $installer = Join-Path $outDir "RPCC-SYS-Desktop-Setup-$version-PENDENTE-ASSINATURA.exe" }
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
if (Test-Path -LiteralPath $publicKey) { Copy-Item -LiteralPath $publicKey -Destination (Join-Path $appRoot 'update-public.pem') -Force }
if (!(Test-Path -LiteralPath $publicKey)) {
  $stalePublicKey = Join-Path $appRoot 'update-public.pem'
  if (Test-Path -LiteralPath $stalePublicKey) { Remove-Item -LiteralPath $stalePublicKey }
}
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
& $MakeNsis /V2 /INPUTCHARSET UTF8 "/DOUTPUT_EXE=$launcherExe" "/DAPP_ROOT=$appRoot" (Join-Path $root 'launcher.nsi')
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $launcherExe)) { throw 'Falha ao compilar o atalho do Desktop.' }
& $MakeNsis /V2 /INPUTCHARSET UTF8 @options "/DOUTPUT_EXE=$pending" "/DAPP_VERSION=$version" "/DAPP_ROOT=$appRoot" "/DPAYLOAD_ROOT=$payloadRoot" "/DLAUNCHER_EXE=$launcherExe" (Join-Path $root 'installer.nsi')
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $pending)) { throw 'Falha ao compilar o instalador.' }

function Sign-Installer([string]$file) {
  if (!$CertificateThumbprint) { return }
  $signArgs = @('sign', '/sha1', $CertificateThumbprint, '/fd', 'SHA256', '/tr', 'http://timestamp.digicert.com', '/td', 'SHA256')
  & $SignTool @signArgs $file
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao assinar. Não publique o instalador.' }
  & $SignTool verify /pa $file
  if ($LASTEXITCODE -ne 0) { throw 'Assinatura do instalador não validada.' }
}
if ($CertificateThumbprint) {
  Sign-Installer $pending
} elseif ($PrepareForSigning) {
  Write-Warning 'Instalador preparado para assinatura externa. Não publique este arquivo antes de assinar e verificar.'
} else {
  Write-Warning 'Build sem assinatura. Use apenas para validação local.'
}
Move-Item -LiteralPath $pending -Destination $installer -Force
Get-FileHash -LiteralPath $installer -Algorithm SHA256

if ($IncludeUpdatePackages) {
  Add-Type -AssemblyName System.Security
  New-Item -ItemType Directory -Path $updatesDir -Force | Out-Null
  foreach ($runtime in $runtimes) {
    $package = Join-Path $updatesDir "RPCC-SYS-Desktop-$version-$($runtime.Target).exe"
    & $MakeNsis /V2 /INPUTCHARSET UTF8 "/DOUTPUT_EXE=$package.part" "/DAPP_VERSION=$version" "/DAPP_ROOT=$appRoot" "/DPAYLOAD_ROOT=$payloadRoot" "/DUPDATE_TARGET=$($runtime.Target)" (Join-Path $root 'installer.nsi')
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath "$package.part")) { throw "Falha no pacote $($runtime.Target)." }
    Sign-Installer "$package.part"
    Move-Item -LiteralPath "$package.part" -Destination $package
  }
  $privateBytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($protectedKey), $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
  try {
    [Text.Encoding]::UTF8.GetString($privateBytes) | & node.exe (Join-Path $root 'release-tools.cjs') manifest $releaseDir $version $publicKey
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao assinar os pacotes de atualização.' }
  } finally { [Array]::Clear($privateBytes, 0, $privateBytes.Length) }
}
