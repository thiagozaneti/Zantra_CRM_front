param([string]$KeyDirectory = (Join-Path $env:LOCALAPPDATA 'RPCCReleaseSigning'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$publicPath = Join-Path $KeyDirectory 'update-public.pem'
$protectedPath = Join-Path $KeyDirectory 'update-private.dpapi'
if ((Test-Path -LiteralPath $publicPath) -or (Test-Path -LiteralPath $protectedPath)) {
  throw 'Já existe uma chave nesse local. Preserve-a: reinstalar com outra chave rompe o canal de atualização.'
}
New-Item -ItemType Directory -Force -Path $KeyDirectory | Out-Null
$keypair = & node.exe (Join-Path $PSScriptRoot 'release-tools.cjs') keypair | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$keypair.privateKey) { throw 'Falha ao gerar chave de atualização.' }
$privateBytes = [Text.Encoding]::UTF8.GetBytes($keypair.privateKey)
try {
  $protectedBytes = [Security.Cryptography.ProtectedData]::Protect($privateBytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
  $handle = [IO.File]::Open($protectedPath, [IO.FileMode]::CreateNew)
  try { $handle.Write($protectedBytes, 0, $protectedBytes.Length) } finally { $handle.Dispose() }
  Set-Content -LiteralPath $publicPath -Value $keypair.publicKey -Encoding Ascii
} finally {
  [Array]::Clear($privateBytes, 0, $privateBytes.Length)
  $keypair = $null
}
Write-Output "Chave pública criada em $publicPath. Chave privada protegida pelo perfil Windows; nunca copie para a EC2 nem para o Git."
