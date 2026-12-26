# Crea il pacchetto MSIX di StarVoice per il Microsoft Store (gira su GitHub, nella costruzione per Windows).
# Prima va costruito il programma (npm run tauri build). Servono tre variabili, prese da Partner Center
# (Gestione prodotti › Identità del prodotto) e messe in GitHub › Settings › Secrets and variables › Actions › Variables:
#   MSIX_NOME          = Package/Identity/Name
#   MSIX_EDITORE       = Package/Identity/Publisher   (inizia con CN=)
#   MSIX_NOME_EDITORE  = Package/Properties/PublisherDisplayName
# Il pacchetto non va firmato: lo firma Microsoft quando lo approva nello Store.
$ErrorActionPreference = 'Stop'

foreach ($v in 'MSIX_NOME', 'MSIX_EDITORE', 'MSIX_NOME_EDITORE') {
    if (-not [Environment]::GetEnvironmentVariable($v)) { throw "Manca la variabile $v (vedi le istruzioni in cima a questo file)." }
}

# versione a 4 numeri, l'ultimo sempre 0 come vuole lo Store (0.6.0 -> 0.6.0.0)
$conf = Get-Content 'src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
$parti = @(($conf.version -split '[^0-9]+') | Where-Object { $_ -ne '' } | Select-Object -First 3)
while ($parti.Count -lt 3) { $parti += '0' }
$versione = ($parti -join '.') + '.0'

$exe = 'src-tauri/target/release/starvoice.exe'
if (-not (Test-Path $exe)) { throw "Non trovo ${exe}: prima va costruito il programma." }

$uscita = 'target-msix'
$cartella = Join-Path $uscita 'pacchetto'
if (Test-Path $uscita) { Remove-Item $uscita -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $cartella 'Assets') | Out-Null

Copy-Item $exe (Join-Path $cartella 'StarVoice.exe')
foreach ($logo in 'StoreLogo', 'Square44x44Logo', 'Square150x150Logo') {
    Copy-Item "src-tauri/icons/$logo.png" (Join-Path $cartella "Assets/$logo.png")
}

# nel manifesto i valori vanno scritti come testo XML sicuro
function Xml([string]$s) { [System.Security.SecurityElement]::Escape($s) }
$m = Get-Content 'strumenti/msix/AppxManifest.xml' -Raw -Encoding UTF8
$m = $m.Replace('{NOME}', (Xml $env:MSIX_NOME)).Replace('{EDITORE}', (Xml $env:MSIX_EDITORE)).Replace('{NOME_EDITORE}', (Xml $env:MSIX_NOME_EDITORE)).Replace('{VERSIONE}', $versione)
[System.IO.File]::WriteAllText((Join-Path $cartella 'AppxManifest.xml'), $m, (New-Object System.Text.UTF8Encoding($false)))

# makeappx arriva con il Windows SDK (già presente sulle macchine Windows di GitHub)
$makeappx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\makeappx.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1
if (-not $makeappx) { throw 'Non trovo makeappx.exe (Windows SDK).' }

$msix = Join-Path $uscita "StarVoice_${versione}_x64.msix"
& $makeappx.FullName pack /d $cartella /p $msix /o
if ($LASTEXITCODE -ne 0) { throw "makeappx si è fermato con l'errore $LASTEXITCODE." }
Write-Host "Pacchetto pronto: $msix"
