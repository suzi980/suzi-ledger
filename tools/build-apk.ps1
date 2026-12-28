param()
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$sdk = if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { if (-not $env:ANDROID_SDK_ROOT) { throw 'Set ANDROID_SDK_ROOT to an Android SDK containing build-tools/android-14, platforms/android-34 and a JDK.' } $env:ANDROID_SDK_ROOT }
$bt = Join-Path $sdk 'android-14'
$jdk = Join-Path $sdk 'jdk-21.0.2'
$androidJar = Join-Path $sdk 'android-34\android.jar'
if (-not (Test-Path $androidJar)) { throw "android.jar not found at $androidJar" }
$aapt = Join-Path $bt 'aapt.exe'
$zipalign = Join-Path $bt 'zipalign.exe'
$apksigner = Join-Path $bt 'apksigner.bat'
$d8 = Join-Path $bt 'd8.bat'
$javac = Join-Path $jdk 'bin\javac.exe'
$keytool = Join-Path $jdk 'bin\keytool.exe'
$env:JAVA_HOME = $jdk
$env:Path = "$jdk\bin;$env:Path"
$app = Join-Path $root 'app'
$out = Join-Path $root 'dist'
$build = Join-Path $root 'build'
$gen = Join-Path $build 'gen'
$classes = Join-Path $build 'classes'
$dex = Join-Path $build 'dex'

# ---- 1. Offline manual-only build: no AI endpoint, no token, no credentials ----
$cfgText = "/* Offline manual edition. No network endpoints or credentials are embedded. */`nwindow.SUZI_BRIDGE_CONFIG = {`"manualOnly`":true};`n"
[IO.File]::WriteAllText((Join-Path $app 'assets\www\js\runtime-config.js'), $cfgText, [Text.UTF8Encoding]::new($false))
$privateAssets = Join-Path $app 'assets\private'
if (Test-Path $privateAssets) { Remove-Item -Recurse -Force $privateAssets }

foreach ($d in @($build,$gen,$classes,$dex)) { if (Test-Path $d) { Remove-Item -Recurse -Force $d }; New-Item -ItemType Directory -Force $d | Out-Null }
New-Item -ItemType Directory -Force $out | Out-Null

Write-Host '[1/6] aapt resources...'
& $aapt package -f -m -J $gen -M (Join-Path $app 'AndroidManifest.xml') -S (Join-Path $app 'res') -A (Join-Path $app 'assets') -I $androidJar
if ($LASTEXITCODE -ne 0) { throw 'aapt resource compile failed' }

Write-Host '[2/6] javac...'
$sources = @((Join-Path $gen 'com\suzi\ledger\R.java')) + @(Get-ChildItem -Path (Join-Path $app 'src') -Recurse -Filter '*.java' | ForEach-Object { $_.FullName })
$lambdaStubs = Join-Path $bt 'core-lambda-stubs.jar'
& $javac -encoding UTF-8 --release 8 -Xlint:-options -classpath "$androidJar;$lambdaStubs" -d $classes @sources 2>&1 | ForEach-Object { if ($_ -notmatch 'bootstrap class path|source value 8|target value 8|deprecat|lambda') { Write-Host $_ } }
if ($LASTEXITCODE -ne 0) { throw 'javac failed' }

Write-Host '[3/6] d8 dex...'
$classFiles = Get-ChildItem -Path $classes -Recurse -Filter '*.class' | ForEach-Object { $_.FullName }
& $d8 --release --lib $androidJar --min-api 26 --output $dex @classFiles
if ($LASTEXITCODE -ne 0) { throw 'd8 failed' }

Write-Host '[4/6] package resources + classes.dex...'
$unaligned = Join-Path $build 'unaligned.apk'
& $aapt package -f -M (Join-Path $app 'AndroidManifest.xml') -S (Join-Path $app 'res') -A (Join-Path $app 'assets') -I $androidJar -F $unaligned
if ($LASTEXITCODE -ne 0) { throw 'aapt package failed' }
Push-Location $dex
& $aapt add -k $unaligned 'classes.dex'
$addCode = $LASTEXITCODE
Pop-Location
if ($addCode -ne 0) { throw 'aapt add dex failed' }

# Optional on-device AI runtime: official llama.cpp Android arm64 binaries, packaged as native libs
# so Android extracts them executable into nativeLibraryDir. No model weights are bundled here.
$libSrc = Join-Path $app 'libs\arm64-v8a'
if (Test-Path $libSrc) {
  Write-Host '[4b/6] package arm64 llama.cpp runtime...'
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [System.IO.Compression.ZipFile]::Open($unaligned, 'Update')
  try {
    foreach ($f in Get-ChildItem $libSrc -Filter '*.so') {
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, 'lib/arm64-v8a/' + $f.Name, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  } finally { $zip.Dispose() }
}
$aligned = Join-Path $build 'aligned.apk'
& $zipalign -f -p 4 $unaligned $aligned
if ($LASTEXITCODE -ne 0) { throw 'zipalign failed' }

Write-Host '[5/6] sign...'
# Never commit a private signing key. Provide your own keystore via environment variables.
$ks = $env:SUZI_KEYSTORE
$ksPass = $env:SUZI_KEYSTORE_PASS
$keyAlias = if ($env:SUZI_KEY_ALIAS) { $env:SUZI_KEY_ALIAS } else { 'suzi-release' }
if (-not $ks -or -not $ksPass) { throw 'Set SUZI_KEYSTORE and SUZI_KEYSTORE_PASS to sign a release APK. Keep the keystore outside this repository.' }
if (-not (Test-Path $ks)) { throw "Keystore not found: $ks" }
$final = Join-Path $out 'SuziLedger-2.23.2-public.apk'
& $apksigner sign --ks $ks --ks-key-alias $keyAlias --ks-pass "pass:$ksPass" --key-pass "pass:$ksPass" --v4-signing-enabled false --out $final $aligned
if ($LASTEXITCODE -ne 0) { throw 'apksigner sign failed' }
Write-Host '[6/6] verify...'
& $apksigner verify --verbose --print-certs $final
if ($LASTEXITCODE -ne 0) { throw 'apksigner verify failed' }
& $aapt dump badging $final | Select-String -Pattern "^package:|^application-label:|^launchable-activity:|^sdkVersion|^targetSdkVersion|^native-code" | ForEach-Object { $_.Line }
$fi = Get-Item $final
Write-Host ("APK built: {0} ({1:N1} MB)" -f $fi.FullName, ($fi.Length / 1MB))
Write-Host 'Mode: LOCAL-FIRST | optional on-device llama.cpp runtime if present in app/libs/arm64-v8a | encrypted backup to your own Nutstore WebDAV'
