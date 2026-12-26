# Signs the store builds of Jaddeh with the game's own key, on the Windows computer that builds them ("Signing" in
# games/race/README.md). Run it after gradlew assembleBazaarRelease:
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File games\race\android\sign.ps1
#
# The first time, it asks for a password and makes the key. After that it asks for that password, signs the unsigned
# release builds and checks them. The password goes to Java's tools through this process's environment only: it's never
# shown, written to a file or put on a command line. A store takes an update only with the key of the version before it,
# so the key's folder and the password need safe copies.
#
# (Keep this file in plain ASCII: Windows PowerShell 5 misreads anything else without a byte order mark.)
param(
  # The builds to sign. Without it: the unsigned release builds of this project.
  [string[]]$Apk,
  [string]$KeyDir = (Join-Path $HOME 'jaddeh-key')
)
$ErrorActionPreference = 'Stop'
$alias = 'jaddeh'
$key = Join-Path $KeyDir 'jaddeh.p12'

function Stop-With([string]$Message) {
  Write-Host ''
  Write-Host $Message -ForegroundColor Red
  exit 1
}

# Java (keytool) and the Android SDK's build tools (apksigner, aapt2).
$java = @($env:JAVA_HOME) + @(Get-ChildItem "$env:ProgramFiles\Microsoft\jdk-*" -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }) |
  Where-Object { $_ -and (Test-Path (Join-Path $_ 'bin\keytool.exe')) } | Select-Object -First 1
if (-not $java) { Stop-With 'Java was not found: set JAVA_HOME to the folder of JDK 21.' }
$env:JAVA_HOME = $java
$keytool = Join-Path $java 'bin\keytool.exe'
$tools = @($env:ANDROID_HOME, "$env:LOCALAPPDATA\Android\Sdk") | Where-Object { $_ -and (Test-Path (Join-Path $_ 'build-tools')) } |
  ForEach-Object { Get-ChildItem (Join-Path $_ 'build-tools') -Directory } | Where-Object { $_.Name -match '^\d+(\.\d+)+$' } |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1 -ExpandProperty FullName
if (-not $tools) { Stop-With 'The Android SDK''s build tools were not found: set ANDROID_HOME to the SDK''s folder.' }

if (-not $Apk) {
  $Apk = @(Get-ChildItem (Join-Path $PSScriptRoot 'app\build\outputs\apk\*\release\*-unsigned.apk') -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
}
if (-not $Apk) { Stop-With 'There is no unsigned release build here yet. Build one first: gradlew assembleBazaarRelease' }
foreach ($file in $Apk) { if (-not (Test-Path -LiteralPath $file)) { Stop-With "Not found: $file" } }

function Read-Password([string]$Prompt) {
  $typed = Read-Host $Prompt -AsSecureString
  $text = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($typed)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($text) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($text) }
}

try {
  $made = $false
  if (Test-Path -LiteralPath $key) {
    Write-Host "The game's key: $key"
    for ($try = 1; ; $try++) {
      $env:JADDEH_KEY_PASSWORD = Read-Password "The key's password"
      if ($env:JADDEH_KEY_PASSWORD) {
        & $keytool -list -keystore $key -storetype PKCS12 -alias $alias -storepass:env JADDEH_KEY_PASSWORD | Out-Null
        if ($LASTEXITCODE -eq 0) { break }
      }
      if ($try -ge 5) { Stop-With 'That is not the password. Nothing was signed.' }
      Write-Host 'That is not the password. Try again.' -ForegroundColor Yellow
    }
  } else {
    Write-Host "This makes the game's own key. Choose a password for it: at least 10 English letters, digits or signs, no spaces."
    Write-Host 'Nothing shows while you type but stars. Write the password down: nobody can get it back for you.'
    while ($true) {
      $first = Read-Password 'A new password for the key'
      if ($first -notmatch '^[\x21-\x7e]{10,100}$') { Write-Host 'At least 10 English letters, digits or signs, no spaces. Try again.' -ForegroundColor Yellow; continue }
      if ((Read-Password 'The same password again') -cne $first) { Write-Host 'Those two were not the same. Try again.' -ForegroundColor Yellow; continue }
      $env:JADDEH_KEY_PASSWORD = $first
      break
    }
    $first = $null
    New-Item -ItemType Directory -Force $KeyDir | Out-Null
    # Under another name until it's whole.
    $new = "$key.new"
    if (Test-Path -LiteralPath $new) { Remove-Item -LiteralPath $new }
    & $keytool -genkeypair -keystore $new -storetype PKCS12 -alias $alias -keyalg RSA -keysize 4096 -validity 12000 -dname 'CN=Jaddeh, OU=Games, O=charehco.ir, C=IR' -storepass:env JADDEH_KEY_PASSWORD
    if ($LASTEXITCODE -ne 0) { Stop-With 'The key could not be made. Nothing was signed.' }
    Move-Item -LiteralPath $new -Destination $key
    Set-Content -LiteralPath (Join-Path $KeyDir 'READ-ME.txt') -Encoding ascii -Value @(
      'jaddeh.p12 is the key of the game Jaddeh (ir.charehco.jaddeh) in Cafe Bazaar and Myket.',
      'Every version is signed with it. Without this file and its password, no update can ever be published.',
      'Keep copies of this folder in at least two other places, and the password on paper, not in this folder.',
      '',
      "For the tools: PKCS12, alias `"$alias`", one password for the file and the key."
    )
    $made = $true
  }

  foreach ($file in $Apk) {
    $file = (Resolve-Path -LiteralPath $file).ProviderPath
    $about = & "$tools\aapt2.exe" dump badging $file | Select-String -Pattern "^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'" | Select-Object -First 1
    if (-not $about) { Stop-With "This is not an app: $file" }
    $parts = $about.Matches[0].Groups
    $id = $parts[1].Value; $code = $parts[2].Value; $version = $parts[3].Value
    if ($id -ne 'ir.charehco.jaddeh') { Stop-With "This is another app ($id): $file" }
    # app-bazaar-release-unsigned.apk becomes jaddeh-bazaar-1.0.0.apk, beside it: under another name until it's checked.
    $store = if ((Split-Path $file -Leaf) -match 'bazaar|myket') { $Matches[0] } else { 'release' }
    $out = Join-Path (Split-Path $file) "jaddeh-$store-$version.apk"
    $new = "$out.new"
    & "$tools\apksigner.bat" sign --ks $key --ks-type PKCS12 --ks-key-alias $alias --ks-pass env:JADDEH_KEY_PASSWORD --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false --out $new $file
    if ($LASTEXITCODE -ne 0) { Stop-With "Signing failed: $file" }
    $seal = @(& "$tools\apksigner.bat" verify --verbose --print-certs $new)
    if ($LASTEXITCODE -ne 0) { Stop-With "The signature is not right: $new" }
    Move-Item -Force -LiteralPath $new -Destination $out
    Write-Host ''
    Write-Host "Signed: $out" -ForegroundColor Green
    Write-Host "Version $version (code $code), for $store"
    $seal | Select-String -Pattern 'certificate SHA-256 digest: ([0-9a-f]{64})' | Select-Object -First 1 | ForEach-Object { Write-Host "The key's fingerprint (public, SHA-256): $($_.Matches[0].Groups[1].Value)" }
  }

  if ($made) {
    Write-Host ''
    Write-Host "KEEP THE KEY SAFE. It is in $KeyDir" -ForegroundColor Yellow
    Write-Host 'Copy that folder to at least two other places (a USB stick, another computer) and write the password down on paper.' -ForegroundColor Yellow
    Write-Host 'If either is lost, the game can never be updated in the stores.' -ForegroundColor Yellow
  }
} finally {
  Remove-Item Env:\JADDEH_KEY_PASSWORD -ErrorAction SilentlyContinue
}
