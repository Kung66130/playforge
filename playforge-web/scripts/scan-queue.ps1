$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$env:PF_SCANNER_HOME=Join-Path $env:LOCALAPPDATA 'PlayforgeScanner'
$env:PF_CLAMSCAN=Join-Path $env:PF_SCANNER_HOME 'bin/clamav-1.5.5.win.x64/clamscan.exe'
$cfg=Get-Content "$env:PF_SCANNER_HOME/settings.json" -Raw | ConvertFrom-Json
$env:PGHOST=$cfg.host
$env:PGUSER=$cfg.user
$env:PGDATABASE='postgres'
$env:PG_CA=Get-Content "$env:LOCALAPPDATA/Playforge-supabase.crt" -Raw
$env:PGPASSWORD=[Net.NetworkCredential]::new('',(Get-Content "$env:LOCALAPPDATA/Playforge-app-sg.dpapi" | ConvertTo-SecureString)).Password
$env:PLAYFORGE_DRIVE_REFRESH_TOKEN=[Net.NetworkCredential]::new('',(Get-Content "$env:LOCALAPPDATA/Playforge-drive.dpapi" | ConvertTo-SecureString)).Password
$env:PLAYFORGE_DRIVE_QUARANTINE=$cfg.quarantine
$daily=Get-ChildItem "$env:PF_SCANNER_HOME/db/daily.c?d" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if(!$daily -or $daily.LastWriteTime -lt (Get-Date).AddHours(-24)){
  & (Join-Path (Split-Path $env:PF_CLAMSCAN) 'freshclam.exe') --config-file=scripts/freshclam.conf --datadir="$env:PF_SCANNER_HOME/db" --quiet
}
node --env-file=.env.local scripts/scan-queue.mjs
exit $LASTEXITCODE
