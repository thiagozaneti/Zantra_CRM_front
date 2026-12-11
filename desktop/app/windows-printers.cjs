const { execFile } = require('node:child_process');
const path = require('node:path');

const command = `
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Get-WmiObject -Class Win32_Printer -Property Name,DriverName,PortName,Default,WorkOffline,PrinterStatus,DetectedErrorState,Network -ErrorAction Stop |
  ForEach-Object {
    $fields = @($_.Name, $_.DriverName, $_.PortName, $_.Default, $_.WorkOffline, $_.PrinterStatus, $_.DetectedErrorState, $_.Network)
    $encodedFields = @($fields | ForEach-Object { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([string]$_)) })
    [string]::Join('|', $encodedFields)
  }
`;

// Win7 may have PowerShell 2, which has no ConvertTo-Json.
function parseMetadata(output) {
  return output.split(/\r?\n/).flatMap((line) => {
    if (!/^[a-z0-9+/=|]+$/i.test(line)) return [];
    const fields = line.split('|').map((value) => Buffer.from(value, 'base64').toString('utf8'));
    if (fields.length !== 8 || !fields[0]) return [];
    const [Name, DriverName, PortName, preferred, offline, status, error, network] = fields;
    return [{ Name, DriverName, PortName, Default: preferred === 'True', WorkOffline: offline === 'True',
      PrinterStatus: Number(status), DetectedErrorState: Number(error), Network: network === 'True' }];
  });
}

function makeWindowsPrinterMetadata() {
  let cached = [];
  let expires = 0;
  let pending;
  return () => {
    if (process.platform !== 'win32') return Promise.resolve([]);
    if (pending) return pending;
    if (Date.now() < expires) return Promise.resolve(cached);
    const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const encoded = Buffer.from(command, 'utf16le').toString('base64');
    pending = new Promise((resolve) => {
      execFile(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
        windowsHide: true, timeout: 2500, maxBuffer: 256 * 1024,
      }, (error, stdout) => {
        cached = error ? [] : parseMetadata(stdout.trim());
        expires = Date.now() + 10_000;
        resolve(cached);
      });
    }).finally(() => { pending = undefined; });
    return pending;
  };
}

module.exports = { makeWindowsPrinterMetadata };
