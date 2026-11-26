import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export type DownloadPlatform = 'windows' | 'macos' | 'linux' | 'android';

export interface PackagedAppResult {
  filePath: string;
  fileName: string;
  contentType: string;
  cleanup: () => void;
}

function copyDirRecursive(src: string, dest: string) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function writeExecutable(filePath: string, content: string) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
  try {
    fs.chmodSync(filePath, 0o755);
  } catch {
    // ignore on platforms without chmod
  }
}

function createAppConfigContent(serverOrigin: string): string {
  const safeOrigin = serverOrigin.replace(/\/+$/, '').replace(/"/g, '\\"');
  return `// DevMaster Academy — Oflayn ilova konfiguratsiyasi
// Oflayn rejimda barcha darslar, testlar, kod muhiti va o'yinlar ishlaydi.
// Internet ulanganda ma'lumotlar bazasi va AI quyidagi serverga ulanadi:
window.__DEVMASTER_SERVER_URL__ = "${safeOrigin}";
window.__DEVMASTER_OFFLINE_PACKAGE__ = true;
`;
}

function populateWindowsFiles(rootDir: string, serverOrigin: string) {
  // 1. Double-click launcher (no Node/Python required — uses built-in Windows PowerShell)
  const cmdLauncher = `@echo off
title DevMaster Academy
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0Start-DevMaster.ps1"
`;
  fs.writeFileSync(path.join(rootDir, 'DevMaster.cmd'), cmdLauncher.replace(/\n/g, '\r\n'), 'utf8');

  // 2. Zero-dependency PowerShell HTTP SPA server + native Chromium/Edge --app window launcher
  const psScript = `$ErrorActionPreference = "SilentlyContinue"
$AppDir = Join-Path $PSScriptRoot "app"
if (-not (Test-Path $AppDir)) {
  [System.Windows.Forms.MessageBox]::Show("app papkasi topilmadi!", "DevMaster Academy")
  exit 1
}

$Port = 4173
$Listener = $null
for ($p = 4173; $p -le 4195; $p++) {
  try {
    $l = New-Object System.Net.HttpListener
    $l.Prefixes.Add("http://127.0.0.1:$p/")
    $l.Start()
    $Listener = $l
    $Port = $p
    break
  } catch {
    if ($l) { $l.Close() }
  }
}

if (-not $Listener) {
  exit 1
}

$Url = "http://127.0.0.1:$Port/"

# Open in frameless native app window (Edge or Chrome), fallback to default browser
$EdgePaths = @(
  "$env:ProgramFiles(x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe"
)
$ChromePaths = @(
  "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",
  "$env:ProgramFiles(x86)\\Google\\Chrome\\Application\\chrome.exe",
  "$env:LocalAppData\\Google\\Chrome\\Application\\chrome.exe"
)

$Launched = $false
foreach ($exe in ($EdgePaths + $ChromePaths)) {
  if ($exe -and (Test-Path $exe)) {
    Start-Process -FilePath $exe -ArgumentList "--app=$Url", "--window-size=1280,820"
    $Launched = $true
    break
  }
}
if (-not $Launched) {
  Start-Process $Url
}

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".mjs"  = "application/javascript; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".webmanifest" = "application/manifest+json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".webp" = "image/webp"
  ".ico"  = "image/x-icon"
  ".woff" = "font/woff"
  ".woff2"= "font/woff2"
  ".mp3"  = "audio/mpeg"
}

try {
  while ($Listener.IsListening) {
    $Context = $Listener.GetContext()
    $ReqPath = [System.Uri]::UnescapeDataString($Context.Request.Url.AbsolutePath.TrimStart('/'))
    if ([string]::IsNullOrWhiteSpace($ReqPath)) { $ReqPath = "index.html" }

    $FullPath = Join-Path $AppDir ($ReqPath -replace '/', '\\')
    if (-not (Test-Path $FullPath -PathType Leaf)) {
      $FullPath = Join-Path $AppDir "index.html"
    }

    $Ext = [System.IO.Path]::GetExtension($FullPath).ToLower()
    $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
    $Bytes = [System.IO.File]::ReadAllBytes($FullPath)

    $Context.Response.ContentType = $ContentType
    $Context.Response.ContentLength64 = $Bytes.Length
    $Context.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    $Context.Response.OutputStream.Close()
  }
} finally {
  if ($Listener) { $Listener.Stop(); $Listener.Close() }
}
`;
  fs.writeFileSync(path.join(rootDir, 'Start-DevMaster.ps1'), psScript.replace(/\n/g, '\r\n'), 'utf8');

  // 3. Desktop shortcut creator
  const vbsShortcut = `Set WshShell = WScript.CreateObject("WScript.Shell")
Set Fso = CreateObject("Scripting.FileSystemObject")
ScriptDir = Fso.GetParentFolderName(WScript.ScriptFullName)
DesktopPath = WshShell.SpecialFolders("Desktop")
Set Shortcut = WshShell.CreateShortcut(DesktopPath & "\\DevMaster Academy.lnk")
Shortcut.TargetPath = ScriptDir & "\\DevMaster.cmd"
Shortcut.WorkingDirectory = ScriptDir
Shortcut.WindowStyle = 7
Shortcut.Description = "DevMaster Academy — Oflayn Dasturlash Maktabi"
Shortcut.Save
MsgBox "DevMaster Academy yorlig'i Ish stoliga (Desktop) muvaffaqiyatli qo'shildi!", 64, "DevMaster Academy"
`;
  fs.writeFileSync(
    path.join(rootDir, 'Desktopga-Yorliq-Qoshish.vbs'),
    vbsShortcut.replace(/\n/g, '\r\n'),
    'utf8'
  );

  // 4. Optional Electron .exe builder kit
  const electronDir = path.join(rootDir, 'electron-exe-builder');
  fs.mkdirSync(electronDir, { recursive: true });
  fs.writeFileSync(
    path.join(electronDir, 'package.json'),
    JSON.stringify(
      {
        name: 'devmaster-academy-desktop',
        version: '1.0.0',
        description: 'DevMaster Academy Desktop Offline App',
        main: 'main.cjs',
        scripts: {
          start: 'electron .',
          'build:exe': 'electron-builder --win nsis portable',
        },
        devDependencies: {
          electron: '^33.0.0',
          'electron-builder': '^25.1.8',
        },
        build: {
          appId: 'uz.devmaster.academy',
          productName: 'DevMaster Academy',
          files: ['main.cjs', '../app/**/*'],
          win: {
            target: ['nsis', 'portable'],
          },
        },
      },
      null,
      2
    ),
    'utf8'
  );
  fs.writeFileSync(
    path.join(electronDir, 'main.cjs'),
    `const { app, BrowserWindow } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

const appDir = path.resolve(__dirname, '../app');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function startLocalServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\\/+/, '') || 'index.html';
      let filePath = path.join(appDir, reqPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(appDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

app.whenReady().then(async () => {
  const { server, port } = await startLocalServer();
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    title: 'DevMaster Academy',
    backgroundColor: '#0a0912',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true },
  });
  win.loadURL(\`http://127.0.0.1:\${port}/\`);
  win.on('closed', () => server.close());
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`,
    'utf8'
  );

  // 5. Uzbek README
  const readme = `DevMaster Academy — Windows Oflayn Ilovasi
==========================================

1. Ushbu ZIP arxivni istalgan papkaga oching (Extract All).
2. "DevMaster.cmd" faylini ikki marta bosing — DevMaster alohida ilova oynasida ochiladi!
   (Hech qanday qo'shimcha dastur o'rnatish shart emas!)
3. Ish stoliga (Desktop) yorliq qo'shish uchun "Desktopga-Yorliq-Qoshish.vbs" ni bosing.

Oflayn va Onlayn ishlash:
- Oflayn: 250 ta dars, testlar, jonli kod muhiti (IDE), o'yinlar, profil va do'kon to'liq ishlaydi.
- Onlayn: Internet ulanganda natijalaringiz avtomatik markaziy serverga (${serverOrigin}) saqlanadi va AI yordamchi ishlaydi.

Agar alohida .EXE o'rnatuvchi (installer) yasamoqchi bo'lsangiz:
- "electron-exe-builder" papkasida: npm install && npm run build:exe
`;
  fs.writeFileSync(path.join(rootDir, 'OQING-Windows.txt'), readme.replace(/\n/g, '\r\n'), 'utf8');
}

function populateMacOSFiles(rootDir: string, serverOrigin: string) {
  const appBundle = path.join(rootDir, 'DevMaster.app');
  const contentsDir = path.join(appBundle, 'Contents');
  const macOsDir = path.join(contentsDir, 'MacOS');
  const resourcesDir = path.join(contentsDir, 'Resources');
  fs.mkdirSync(macOsDir, { recursive: true });
  fs.mkdirSync(resourcesDir, { recursive: true });

  // Copy app inside bundle Resources/app as well as keeping clean structure
  const infoPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>DevMaster Academy</string>
  <key>CFBundleDisplayName</key>
  <string>DevMaster Academy</string>
  <key>CFBundleIdentifier</key>
  <string>uz.devmaster.academy</string>
  <key>CFBundleVersion</key>
  <string>1.0.0</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>DevMaster</string>
  <key>LSMinimumSystemVersion</key>
  <string>11.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
`;
  fs.writeFileSync(path.join(contentsDir, 'Info.plist'), infoPlist, 'utf8');

  const macLauncher = `#!/bin/sh
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../../.." && pwd)/app"
if [ ! -d "$APP_DIR" ]; then
  APP_DIR="$SCRIPT_DIR/../Resources/app"
fi

PORT=4173
while lsof -i :"$PORT" >/dev/null 2>&1; do
  PORT=$((PORT + 1))
done

URL="http://127.0.0.1:$PORT/"

if command -v python3 >/dev/null 2>&1; then
  python3 - "$APP_DIR" "$PORT" <<'PYEOF' &
import sys, os, http.server, socketserver
app_dir = sys.argv[1]
port = int(sys.argv[2])
os.chdir(app_dir)
class SpaHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?')[0].lstrip('/') or 'index.html'
        if not os.path.isfile(os.path.join(app_dir, path)):
            self.path = '/index.html'
        return super().do_GET()
    def log_message(self, format, *args):
        pass
with socketserver.TCPServer(('127.0.0.1', port), SpaHandler) as httpd:
    httpd.serve_forever()
PYEOF
elif command -v node >/dev/null 2>&1; then
  node -e "const http=require('http'),fs=require('fs'),p=require('path');const d=process.argv[1];http.createServer((q,s)=>{let f=p.join(d,decodeURIComponent((q.url||'/').split('?')[0]).replace(/^\\/+/, '')||'index.html');if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=p.join(d,'index.html');fs.createReadStream(f).pipe(s);}).listen(Number(process.argv[2]),'127.0.0.1');" "$APP_DIR" "$PORT" &
fi

SERVER_PID=$!
sleep 0.6

if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$URL" --window-size=1280,820
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$URL" --window-size=1280,820
elif [ -d "/Applications/Brave Browser.app" ]; then
  open -na "Brave Browser" --args --app="$URL" --window-size=1280,820
else
  open "$URL"
fi

wait $SERVER_PID
`;
  writeExecutable(path.join(macOsDir, 'DevMaster'), macLauncher);
  writeExecutable(
    path.join(rootDir, 'DevMaster.command'),
    `#!/bin/sh
cd "$(dirname "$0")"
exec "./DevMaster.app/Contents/MacOS/DevMaster"
`
  );

  const readme = `DevMaster Academy — macOS Oflayn Ilovasi (Apple Silicon & Intel)
================================================================

Ishga tushirish:
1. ZIP arxivni oching.
2. "DevMaster.app" (yoki "DevMaster.command") ustiga o'ng tugmani bosib "Open" (Ochish) ni tanlang.
   (macOS Gatekeeper xavfsizlik ogohlantirishi chiqsa: Right Click -> Open).

Oflayn va Onlayn imkoniyatlar:
- Oflayn: Barcha 250 ta dars, testlar, IDE va o'yinlar to'liq ishlaydi.
- Onlayn: Internet bo'lganda markaziy server (${serverOrigin}) bilan sinxronlash va AI ishlaydi.
`;
  fs.writeFileSync(path.join(rootDir, 'OQING-macOS.txt'), readme, 'utf8');
}

function populateLinuxFiles(rootDir: string, serverOrigin: string) {
  // Universal POSIX launcher working on Ubuntu, Debian, Fedora, Arch, Mint, openSUSE, Manjaro, Alpine, etc.
  const devmasterSh = `#!/bin/sh
# DevMaster Academy — Universal Linux Launcher (Ubuntu, Debian, Fedora, Arch, Mint, openSUSE va barcha distributivlar)
set -e

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
APP_DIR="$SCRIPT_DIR/app"

if [ ! -d "$APP_DIR" ]; then
  echo "Xato: app papkasi topilmadi ($APP_DIR)" >&2
  exit 1
fi

PORT=4173
while (command -v ss >/dev/null 2>&1 && ss -ltn | grep -q ":$PORT ") || \
      (command -v netstat >/dev/null 2>&1 && netstat -ltn 2>/dev/null | grep -q ":$PORT "); do
  PORT=$((PORT + 1))
done

URL="http://127.0.0.1:$PORT/"

if command -v python3 >/dev/null 2>&1; then
  python3 - "$APP_DIR" "$PORT" <<'PYEOF' &
import sys, os, http.server, socketserver
app_dir = sys.argv[1]
port = int(sys.argv[2])
os.chdir(app_dir)
class SpaHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        req_path = self.path.split('?')[0].lstrip('/') or 'index.html'
        if not os.path.isfile(os.path.join(app_dir, req_path)):
            self.path = '/index.html'
        return super().do_GET()
    def log_message(self, format, *args):
        pass
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('127.0.0.1', port), SpaHandler) as httpd:
    httpd.serve_forever()
PYEOF
  SERVER_PID=$!
elif command -v node >/dev/null 2>&1; then
  node -e "const http=require('http'),fs=require('fs'),p=require('path');const d=process.argv[1];const m={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};http.createServer((q,s)=>{let f=p.join(d,decodeURIComponent((q.url||'/').split('?')[0]).replace(/^\\/+/, '')||'index.html');if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=p.join(d,'index.html');s.writeHead(200,{'Content-Type':m[p.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(s);}).listen(Number(process.argv[2]),'127.0.0.1');" "$APP_DIR" "$PORT" &
  SERVER_PID=$!
elif command -v php >/dev/null 2>&1; then
  php -S "127.0.0.1:$PORT" -t "$APP_DIR" >/dev/null 2>&1 &
  SERVER_PID=$!
elif command -v busybox >/dev/null 2>&1; then
  busybox httpd -f -p "127.0.0.1:$PORT" -h "$APP_DIR" >/dev/null 2>&1 &
  SERVER_PID=$!
else
  echo "Iltimos python3, node yoki php dan birini o'rnating." >&2
  exit 1
fi

trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT INT TERM
sleep 0.5

if command -v google-chrome >/dev/null 2>&1; then
  google-chrome --app="$URL" --window-size=1280,820 >/dev/null 2>&1 &
elif command -v chromium >/dev/null 2>&1; then
  chromium --app="$URL" --window-size=1280,820 >/dev/null 2>&1 &
elif command -v chromium-browser >/dev/null 2>&1; then
  chromium-browser --app="$URL" --window-size=1280,820 >/dev/null 2>&1 &
elif command -v brave-browser >/dev/null 2>&1; then
  brave-browser --app="$URL" --window-size=1280,820 >/dev/null 2>&1 &
elif command -v microsoft-edge >/dev/null 2>&1; then
  microsoft-edge --app="$URL" --window-size=1280,820 >/dev/null 2>&1 &
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 &
else
  echo "Brauzerda oching: $URL"
fi

echo "DevMaster Academy ishlamoqda: $URL (Yopish uchun Ctrl+C)"
wait "$SERVER_PID"
`;
  writeExecutable(path.join(rootDir, 'devmaster.sh'), devmasterSh);

  const installSh = `#!/bin/sh
# DevMaster Academy — Universal Linux O'rnatuvchi (root / sudo talab qilmaydi!)
set -e

SRC_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
INSTALL_DIR="$HOME/.local/share/devmaster-academy"
BIN_DIR="$HOME/.local/bin"
DESKTOP_DIR="$HOME/.local/share/applications"

mkdir -p "$INSTALL_DIR" "$BIN_DIR" "$DESKTOP_DIR"
rm -rf "$INSTALL_DIR/app"
cp -R "$SRC_DIR/app" "$INSTALL_DIR/app"
cp "$SRC_DIR/devmaster.sh" "$INSTALL_DIR/devmaster.sh"
chmod +x "$INSTALL_DIR/devmaster.sh"

ln -sf "$INSTALL_DIR/devmaster.sh" "$BIN_DIR/devmaster"

cat > "$DESKTOP_DIR/devmaster-academy.desktop" <<EOF
[Desktop Entry]
Name=DevMaster Academy
Comment=250 darslik oflayn dasturlash maktabi
Exec=$INSTALL_DIR/devmaster.sh
Icon=$INSTALL_DIR/app/pwa-512x512.png
Terminal=false
Type=Application
Categories=Education;Development;
StartupNotify=true
EOF

chmod +x "$DESKTOP_DIR/devmaster-academy.desktop"
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DESKTOP_DIR" 2>/dev/null || true
fi

echo "✅ DevMaster Academy o'rnatildi!"
echo "Ilovalar menyusidan 'DevMaster Academy' ni oching yoki terminalda 'devmaster' deb yozing."
`;
  writeExecutable(path.join(rootDir, 'install.sh'), installSh);

  const uninstallSh = `#!/bin/sh
set -e
rm -rf "$HOME/.local/share/devmaster-academy"
rm -f "$HOME/.local/bin/devmaster"
rm -f "$HOME/.local/share/applications/devmaster-academy.desktop"
echo "DevMaster Academy o'chirildi."
`;
  writeExecutable(path.join(rootDir, 'uninstall.sh'), uninstallSh);

  const readme = `DevMaster Academy — Universal Linux Ilovasi
===========================================
Barcha Linux tizimlari uchun mos: Ubuntu, Debian, Linux Mint, Fedora, Arch, Manjaro, openSUSE, Kali, Alpine va boshqalar!

1-usul (Darhol ishga tushirish):
  ./devmaster.sh

2-usul (Tizim menyusiga o'rnatish — sudo shart emas):
  ./install.sh
  So'ng ilovalar menyusidan "DevMaster Academy" ni oching!

Oflayn va Onlayn:
- Oflayn: 250 ta dars, testlar, kod muhiti (IDE) va o'yinlar to'liq ishlaydi.
- Onlayn: Internet ulanganda markaziy server (${serverOrigin}) ga saqlash va AI ishlaydi.
`;
  fs.writeFileSync(path.join(rootDir, 'OQING-Linux.txt'), readme, 'utf8');
}

function populateAndroidFiles(rootDir: string, serverOrigin: string) {
  // Rename app -> www for Capacitor APK builder compatibility
  const appPath = path.join(rootDir, 'app');
  const wwwPath = path.join(rootDir, 'www');
  if (fs.existsSync(appPath)) {
    fs.renameSync(appPath, wwwPath);
  }

  fs.writeFileSync(
    path.join(rootDir, 'capacitor.config.json'),
    JSON.stringify(
      {
        appId: 'uz.devmaster.academy',
        appName: 'DevMaster Academy',
        webDir: 'www',
        bundledWebRuntime: false,
        android: {
          allowMixedContent: true,
        },
        server: {
          androidScheme: 'https',
        },
      },
      null,
      2
    ),
    'utf8'
  );

  fs.writeFileSync(
    path.join(rootDir, 'package.json'),
    JSON.stringify(
      {
        name: 'devmaster-academy-android',
        version: '1.0.0',
        description: 'DevMaster Academy Android APK Builder Kit (Offline WebView)',
        scripts: {
          'init:android': 'npx cap add android && npx cap sync android',
          'open:studio': 'npx cap open android',
        },
        dependencies: {
          '@capacitor/android': '^6.1.0',
          '@capacitor/cli': '^6.1.0',
          '@capacitor/core': '^6.1.0',
        },
      },
      null,
      2
    ),
    'utf8'
  );

  writeExecutable(
    path.join(rootDir, 'build-apk.sh'),
    `#!/bin/sh
set -e
echo "1/3: Capacitor paketlari o'rnatilmoqda..."
npm install
echo "2/3: Android loyihasi yaratilmoqda..."
npx cap add android || true
npx cap sync android
echo "3/3: Debug APK yig'ilmoqda (Java 17 & Android SDK talab qilinadi)..."
cd android && ./gradlew assembleDebug
echo "✅ APK tayyor: android/app/build/outputs/apk/debug/app-debug.apk"
`
  );

  const readme = `DevMaster Academy — Android Ilovasi va APK Kit
==============================================

ENG OSON USUL (Telefonda 1 bosishda o'rnatish — tavsiya etiladi!):
1. Android telefoningizda Chrome brauzerida ${serverOrigin} saytini oching.
2. "Ilovani o'rnatish" tugmasini bosing (yoki Chrome menyusi -> "Ilovani o'rnatish" / "Add to Home Screen").
3. Chrome avtomatik ravishda DevMaster ilovasini (WebAPK) telefoningiz ekraniga o'rnatadi va barcha 250 ta dars oflayn ishlaydi!

MUSTAQIL .APK FAYL YIG'ISH (Dasturchilar uchun):
Ushbu papkada tayyor oflayn "www/" va Capacitor konfiguratsiyasi bor:
  chmod +x build-apk.sh && ./build-apk.sh
Natija: android/app/build/outputs/apk/debug/app-debug.apk
`;
  fs.writeFileSync(path.join(rootDir, 'OQING-Android.txt'), readme, 'utf8');
}

async function createZipWithPython(sourceParentDir: string, folderName: string, outZipPath: string) {
  const pyCode = `
import os, sys, zipfile, stat

parent_dir, folder_name, out_zip = sys.argv[1], sys.argv[2], sys.argv[3]
base_dir = os.path.join(parent_dir, folder_name)

with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(base_dir):
        for f in files:
            full = os.path.join(root, f)
            rel = os.path.relpath(full, parent_dir)
            st = os.stat(full)
            zi = zipfile.ZipInfo(rel)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = (stat.S_IMODE(st.st_mode) & 0xFFFF) << 16
            with open(full, 'rb') as fp:
                zf.writestr(zi, fp.read())
`;
  await execFileAsync('python3', ['-c', pyCode, sourceParentDir, folderName, outZipPath], {
    timeout: 60000,
  });
}

export async function buildOfflineAppPackage(
  platform: DownloadPlatform,
  serverOrigin: string
): Promise<PackagedAppResult> {
  const distDir = path.resolve(process.cwd(), 'dist');
  if (!fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error("Ilova paketi hali tayyorlanmagan (dist topilmadi). Avval loyihani build qiling.");
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `devmaster-pkg-${platform}-`));
  const folderName = `DevMaster-Academy-${platform}`;
  const packageRoot = path.join(tmpDir, folderName);
  const appTargetDir = path.join(packageRoot, 'app');

  try {
    copyDirRecursive(distDir, appTargetDir);

    // Inject live server URL for online cloud sync & AI inside the offline package
    fs.writeFileSync(
      path.join(appTargetDir, 'app-config.js'),
      createAppConfigContent(serverOrigin),
      'utf8'
    );

    if (platform === 'windows') {
      populateWindowsFiles(packageRoot, serverOrigin);
      const outZip = path.join(tmpDir, 'DevMaster-Academy-Windows.zip');
      await createZipWithPython(tmpDir, folderName, outZip);
      return {
        filePath: outZip,
        fileName: 'DevMaster-Academy-Windows.zip',
        contentType: 'application/zip',
        cleanup: () => {
          try {
            fs.rmSync(tmpDir, { recursive: true, force: true });
          } catch {}
        },
      };
    }

    if (platform === 'macos') {
      populateMacOSFiles(packageRoot, serverOrigin);
      const outZip = path.join(tmpDir, 'DevMaster-Academy-macOS.zip');
      await createZipWithPython(tmpDir, folderName, outZip);
      return {
        filePath: outZip,
        fileName: 'DevMaster-Academy-macOS.zip',
        contentType: 'application/zip',
        cleanup: () => {
          try {
            fs.rmSync(tmpDir, { recursive: true, force: true });
          } catch {}
        },
      };
    }

    if (platform === 'linux') {
      populateLinuxFiles(packageRoot, serverOrigin);
      const outTar = path.join(tmpDir, 'DevMaster-Academy-Linux-Universal.tar.gz');
      await execFileAsync('tar', ['-czf', outTar, '-C', tmpDir, folderName], {
        timeout: 60000,
      });
      return {
        filePath: outTar,
        fileName: 'DevMaster-Academy-Linux-Universal.tar.gz',
        contentType: 'application/gzip',
        cleanup: () => {
          try {
            fs.rmSync(tmpDir, { recursive: true, force: true });
          } catch {}
        },
      };
    }

    // Android APK Kit
    populateAndroidFiles(packageRoot, serverOrigin);
    const outZip = path.join(tmpDir, 'DevMaster-Academy-Android-APK-Kit.zip');
    await createZipWithPython(tmpDir, folderName, outZip);
    return {
      filePath: outZip,
      fileName: 'DevMaster-Academy-Android-APK-Kit.zip',
      contentType: 'application/zip',
      cleanup: () => {
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch {}
      },
    };
  } catch (err) {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
    throw err;
  }
}
