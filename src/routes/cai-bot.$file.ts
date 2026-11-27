import { createFileRoute } from "@tanstack/react-router";

/**
 * One-line VPS installer for the Zalo bot: `curl -fsSL <site>/cai-bot/install.sh | bash`.
 * Serves the bot program files (no secrets in them); the bot key is typed on the VPS.
 * Re-running the command updates bot.mjs and keeps the saved .env and Zalo login.
 */
function installScript(site: string) {
  return `#!/usr/bin/env bash
set -e
SITE="${site}"
DIR="$HOME/custom-at-bot"
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"
echo "=============================================="
echo "   CÀI BOT ZALO CUSTOM AT"
echo "=============================================="
need_node=1
if command -v node >/dev/null 2>&1; then
  [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] && need_node=0
fi
if [ $need_node -eq 1 ]; then
  echo "-> Đang cài Node.js 20 (1-2 phút)..."
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO bash - >/dev/null
    $SUDO apt-get install -y nodejs >/dev/null
  else
    echo "VPS này không dùng Ubuntu/Debian. Hãy cài Node.js 20 rồi chạy lại lệnh."; exit 1
  fi
fi
command -v pm2 >/dev/null 2>&1 || { echo "-> Cài pm2 (giữ bot chạy 24/7)..."; $SUDO npm install -g pm2 >/dev/null; }
mkdir -p "$DIR"; cd "$DIR"
echo "-> Tải bot mới nhất..."
curl -fsSL "$SITE/cai-bot/bot.mjs" -o bot.mjs
curl -fsSL "$SITE/cai-bot/guard.mjs" -o guard.mjs
curl -fsSL "$SITE/cai-bot/welcome.mjs" -o welcome.mjs
curl -fsSL "$SITE/cai-bot/archives.mjs" -o archives.mjs
curl -fsSL "$SITE/cai-bot/package.json" -o package.json
if [ ! -f .env ] || ! grep -q '^BOT_KEY=..' .env; then
  echo ""
  read -rp "Dán 'Mã bot' (web → trang Bot Zalo → Mã bot) rồi bấm Enter: " KEY < /dev/tty
  printf 'SITE_URL=%s\\nBOT_KEY=%s\\nADMIN_ZALO_IDS=\\nQR_PORT=3939\\n' "$SITE" "$KEY" > .env
fi
echo "-> Cài thư viện Zalo..."
npm install --omit=dev --no-audit --no-fund >/dev/null
if command -v ufw >/dev/null 2>&1; then $SUDO ufw allow 3939/tcp >/dev/null 2>&1 || true; fi
pm2 delete custom-at-bot >/dev/null 2>&1 || true
pm2 start bot.mjs --name custom-at-bot >/dev/null
pm2 save >/dev/null
$SUDO env PATH="$PATH" pm2 startup systemd -u "$(whoami)" --hp "$HOME" >/dev/null 2>&1 || true
IP="$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
echo ""
echo "=============================================="
echo " XONG! Bot đang chạy."
echo " Lần đầu: mở trên điện thoại/máy tính:  http://$IP:3939"
echo " rồi dùng Zalo của tài khoản BOT quét mã QR."
echo " Xem bot đang làm gì:   pm2 logs custom-at-bot"
echo " Khởi động lại bot:     pm2 restart custom-at-bot"
echo " Cập nhật bot:          chạy lại đúng lệnh cài này"
echo "=============================================="
`;
}

/**
 * Windows VPS installer: run in an Administrator PowerShell on the VPS (Remote Desktop):
 * `[Net.ServicePointManager]::SecurityProtocol='Tls12'; irm <site>/cai-bot/install.ps1 | iex`.
 * Installs Node 20, keeps the bot alive with a startup scheduled task (SYSTEM) that loops run.cmd,
 * and drops double-click helpers (xem-log / khoi-dong-lai / dang-nhap-lai). Text is ASCII so old consoles show it.
 */
function installPs1(site: string) {
  return String.raw`$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Site = '${site}'
$Dir = 'C:\custom-at-bot'
$Task = 'CustomAT-Bot'
$NL = [string][char]13 + [string][char]10
Write-Host '=============================================='
Write-Host '   CAI BOT ZALO CUSTOM AT (Windows)'
Write-Host '=============================================='
$me = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host 'Hay mo PowerShell bang quyen Administrator (chuot phai > Run as administrator) roi chay lai lenh.' -ForegroundColor Red
  return
}
function Get-NodeMajor {
  $n = Get-Command node -ErrorAction SilentlyContinue
  if (-not $n) { return 0 }
  $v = ((& $n.Source -v) | Out-String).Trim() -replace '^v', ''
  return [int]($v.Split('.')[0])
}
if ((Get-NodeMajor) -lt 20) {
  Write-Host '-> Dang tai va cai Node.js 20 (1-3 phut)...'
  $msi = Join-Path $env:TEMP 'node20.msi'
  Invoke-WebRequest -UseBasicParsing 'https://nodejs.org/dist/v20.18.1/node-v20.18.1-x64.msi' -OutFile $msi
  $p = Start-Process msiexec.exe -ArgumentList @('/i', ('"' + $msi + '"'), '/qn', '/norestart') -Wait -PassThru
  if ($p.ExitCode -ne 0 -and $p.ExitCode -ne 3010) { throw ('Cai Node.js bi loi, ma ' + $p.ExitCode) }
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  if ((Get-NodeMajor) -lt 20) { throw 'Chua thay Node.js 20. Dong PowerShell, mo lai bang Administrator roi chay lai lenh.' }
}
$node = (Get-Command node).Source
$npm = Join-Path (Split-Path $node) 'npm.cmd'

function Stop-Bot {
  Get-CimInstance Win32_Process -Filter "name='node.exe'" |
    Where-Object { $_.CommandLine -like '*custom-at-bot*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}
if (Get-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue
}
Stop-Bot

New-Item -ItemType Directory -Force -Path $Dir | Out-Null
Set-Location $Dir
Write-Host '-> Tai bot moi nhat...'
Invoke-WebRequest -UseBasicParsing ($Site + '/cai-bot/bot.mjs') -OutFile (Join-Path $Dir 'bot.mjs')
Invoke-WebRequest -UseBasicParsing ($Site + '/cai-bot/guard.mjs') -OutFile (Join-Path $Dir 'guard.mjs')
Invoke-WebRequest -UseBasicParsing ($Site + '/cai-bot/welcome.mjs') -OutFile (Join-Path $Dir 'welcome.mjs')
Invoke-WebRequest -UseBasicParsing ($Site + '/cai-bot/archives.mjs') -OutFile (Join-Path $Dir 'archives.mjs')
Invoke-WebRequest -UseBasicParsing ($Site + '/cai-bot/package.json') -OutFile (Join-Path $Dir 'package.json')

$envFile = Join-Path $Dir '.env'
$hasKey = (Test-Path $envFile) -and (Select-String -Path $envFile -Pattern '^BOT_KEY=..' -Quiet)
if (-not $hasKey) {
  Write-Host ''
  $key = (Read-Host 'Dan Ma bot (web > trang Bot Zalo > Ma bot) roi bam Enter').Trim()
  if (-not $key) { throw 'Chua dan Ma bot. Chay lai lenh va dan Ma bot.' }
  $lines = @(('SITE_URL=' + $Site), ('BOT_KEY=' + $key), 'ADMIN_ZALO_IDS=', 'QR_PORT=3939')
  [IO.File]::WriteAllText($envFile, (($lines -join $NL) + $NL), (New-Object Text.UTF8Encoding($false)))
}

Write-Host '-> Cai thu vien Zalo (1-2 phut)...'
& $npm install --omit=dev --no-audit --no-fund --loglevel=error
if ($LASTEXITCODE -ne 0) { throw 'Cai thu vien bi loi. Chup man hinh gui admin web.' }

$run = @('@echo off', ':loop', ('"' + $node + '" "' + $Dir + '\bot.mjs" >> "' + $Dir + '\bot.log" 2>&1'), 'ping -n 6 127.0.0.1 >nul', 'goto loop') -join $NL
Set-Content -Path (Join-Path $Dir 'run.cmd') -Value $run -Encoding ASCII
$restart = @(
  'Get-CimInstance Win32_Process -Filter "name=''node.exe''" | Where-Object { $_.CommandLine -like ''*custom-at-bot*'' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }',
  'Write-Host ''Da khoi dong lai bot, khoang 5 giay nua bot chay lai.'''
) -join $NL
Set-Content -Path (Join-Path $Dir 'restart.ps1') -Value $restart -Encoding ASCII
Set-Content -Path (Join-Path $Dir 'khoi-dong-lai.cmd') -Encoding ASCII -Value (@('@echo off', 'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0restart.ps1"', 'pause') -join $NL)
Set-Content -Path (Join-Path $Dir 'dang-nhap-lai.cmd') -Encoding ASCII -Value (@('@echo off', 'del /f /q "%~dp0session.json" 2>nul', 'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0restart.ps1"', 'echo Mo http://localhost:3939 roi quet ma QR bang Zalo cua tai khoan bot.', 'pause') -join $NL)
Set-Content -Path (Join-Path $Dir 'xem-log.cmd') -Encoding ASCII -Value (@('@echo off', 'powershell -NoProfile -Command "Get-Content -Path ''%~dp0bot.log'' -Tail 60 -Wait -Encoding UTF8"') -join $NL)

try {
  if (-not (Get-NetFirewallRule -DisplayName 'Custom AT bot 3939' -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName 'Custom AT bot 3939' -Direction Inbound -Protocol TCP -LocalPort 3939 -Action Allow | Out-Null
  }
} catch { }

$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c "' + $Dir + '\run.cmd"') -WorkingDirectory $Dir
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName $Task -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName $Task

Write-Host ''
Write-Host '=============================================='
Write-Host ' XONG! Bot dang chay (tu bat lai khi VPS khoi dong lai).' -ForegroundColor Green
if (-not (Test-Path (Join-Path $Dir 'session.json'))) {
  Write-Host ' Lan dau: mo http://localhost:3939 tren VPS nay,'
  Write-Host ' roi dung Zalo cua tai khoan BOT tren dien thoai quet ma QR.'
  Start-Sleep -Seconds 12
  try { Start-Process 'http://localhost:3939' } catch { }
}
Write-Host ' Trong thu muc C:\custom-at-bot co san:'
Write-Host '   xem-log.cmd        - xem bot dang lam gi'
Write-Host '   khoi-dong-lai.cmd  - khoi dong lai bot'
Write-Host '   dang-nhap-lai.cmd  - quet QR dang nhap Zalo lai'
Write-Host ' Cap nhat bot: chay lai dung lenh cai nay.'
Write-Host '=============================================='
`;
}

/**
 * Double-click installer for Windows VPS (download in the VPS browser, open it): asks for admin rights,
 * saves install.ps1 to a temp file and runs it with -File, so nothing has to be typed or pasted in PowerShell.
 */
function installCmd(site: string) {
  return [
    "@echo off",
    "echo ==============================================",
    "echo    CAI BOT ZALO CUSTOM AT - dang chuan bi...",
    "echo ==============================================",
    "net session >nul 2>&1",
    "if %errorlevel% neq 0 (",
    "  echo Dang xin quyen Administrator, bam Yes...",
    "  powershell -NoProfile -Command \"Start-Process -FilePath '%~f0' -Verb RunAs\"",
    "  exit /b",
    ")",
    "set \"PS1=%TEMP%\\cai-bot.ps1\"",
    "del /f /q \"%PS1%\" >nul 2>&1",
    "echo -^> Buoc 1: tai file cai (toi da 1 phut)...",
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -TimeoutSec 60 '${site}/cai-bot/install.ps1' -OutFile $env:PS1"`,
    "if not exist \"%PS1%\" (",
    "  echo -^> Cach 1 khong duoc, thu cach 2...",
    `  certutil -urlcache -split -f "${site}/cai-bot/install.ps1" "%PS1%" >nul`,
    ")",
    "if not exist \"%PS1%\" (",
    "  echo KHONG TAI DUOC FILE CAI. Chup man hinh nay gui admin web.",
    "  pause",
    "  exit /b",
    ")",
    "echo -^> Buoc 2: chay cai dat...",
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%"',
    "echo.",
    "echo (Neu co chu do o tren, chup man hinh gui admin web.)",
    "pause",
    "",
  ].join("\r\n");
}

/**
 * macOS installer: run in Terminal with `curl -fsSL <site>/cai-bot/install-mac.sh | bash`,
 * or double-click the downloaded cai-bot-mac.command. Installs Node 20 (Homebrew or nodejs.org pkg),
 * keeps the bot alive with a restart loop under `caffeinate` (no sudo, no pm2), and drops
 * double-click helpers in ~/custom-at-bot. The QR page opens at http://localhost:3939 on the Mac itself.
 */
function installMac(site: string) {
  return `#!/usr/bin/env bash
set -e
SITE="${site}"
DIR="$HOME/custom-at-bot"
echo "=============================================="
echo "   CAI BOT ZALO CUSTOM AT (Mac)"
echo "=============================================="
mkdir -p "$DIR"
cd "$DIR"
need_node=1
if command -v node >/dev/null 2>&1; then
  [ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 20 ] && need_node=0
fi
if [ $need_node -eq 1 ]; then
  echo "-> Mac chua co Node.js 20, dang cai (1-2 phut)..."
  if command -v brew >/dev/null 2>&1; then
    brew install node@20 || brew install node || true
    export PATH="/opt/homebrew/opt/node@20/bin:/usr/local/opt/node@20/bin:/opt/homebrew/bin:$PATH"
  else
    TMPD="$DIR/.node-install"
    mkdir -p "$TMPD"
    echo "   Tai Node.js 20 (20-60 giay)..."
    curl -fsSL "https://nodejs.org/dist/v20.18.1/node-v20.18.1.pkg" -o "$TMPD/node.pkg"
    echo "   Mac co the hoi mat khau: nhap mat khau mo May (mang hinh khong hien chu khi go)."
    sudo installer -pkg "$TMPD/node.pkg" -target /
    rm -rf "$TMPD"
    export PATH="/usr/local/bin:$PATH"
  fi
fi
if ! command -v node >/dev/null 2>&1; then
  echo "VAN CHUA THAY Node.js. Dong Terminal, mo lai roi chay lai lenh cai."; exit 1
fi
echo "-> Node.js $(node -v)"
echo "-> Tai bot moi nhat..."
curl -fsSL "$SITE/cai-bot/bot.mjs" -o bot.mjs
curl -fsSL "$SITE/cai-bot/guard.mjs" -o guard.mjs
curl -fsSL "$SITE/cai-bot/welcome.mjs" -o welcome.mjs
curl -fsSL "$SITE/cai-bot/archives.mjs" -o archives.mjs
curl -fsSL "$SITE/cai-bot/package.json" -o package.json
if [ ! -f .env ] || ! grep -q '^BOT_KEY=..' .env; then
  echo ""
  read -rp "Dan 'Ma bot' (web > trang Bot Zalo > Ma bot) roi bam Enter: " KEY < /dev/tty
  printf 'SITE_URL=%s\\nBOT_KEY=%s\\nADMIN_ZALO_IDS=\\nQR_PORT=3939\\n' "$SITE" "$KEY" > .env
fi
echo "-> Cai thu vien Zalo (1-2 phut)..."
npm install --omit=dev --no-audit --no-fund >/dev/null

cat > chay-bot.sh <<'SH'
#!/bin/bash
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:/opt/homebrew/opt/node@20/bin:$PATH"
while true; do
  caffeinate -is node bot.mjs >> bot.log 2>&1
  sleep 5
done
SH
chmod +x chay-bot.sh

if [ -f bot.pid ]; then
  P="$(cat bot.pid)"
  pkill -P "$P" 2>/dev/null || true
  kill "$P" 2>/dev/null || true
fi

cat > xem-log.command <<'CMD'
#!/bin/bash
cd "$(dirname "$0")"
tail -n 80 -f bot.log
CMD
cat > khoi-dong-lai.command <<'CMD'
#!/bin/bash
cd "$(dirname "$0")"
if [ -f bot.pid ]; then P="$(cat bot.pid)"; pkill -P "$P" 2>/dev/null; kill "$P" 2>/dev/null; fi
nohup ./chay-bot.sh >> bot.log 2>&1 &
echo $! > bot.pid
echo "Bot dang chay lai. Dong cua so nay duoc."
sleep 3
CMD
cat > dang-nhap-lai.command <<'CMD'
#!/bin/bash
cd "$(dirname "$0")"
rm -f session.json
if [ -f bot.pid ]; then P="$(cat bot.pid)"; pkill -P "$P" 2>/dev/null; kill "$P" 2>/dev/null; fi
nohup ./chay-bot.sh >> bot.log 2>&1 &
echo $! > bot.pid
echo "Bot dang khoi dong lai, mo trang ma QR trong 8 giay..."
sleep 8
open http://localhost:3939 || true
CMD
chmod +x xem-log.command khoi-dong-lai.command dang-nhap-lai.command

nohup ./chay-bot.sh >> bot.log 2>&1 &
echo $! > bot.pid
echo ""
echo "=============================================="
echo " XONG! Bot dang chay tren Mac."
if [ ! -f session.json ]; then
  echo " Lan dau: mo http://localhost:3939 tren Mac,"
  echo " roi dung Zalo cua tai khoan BOT tren dien thoai quet ma QR."
  sleep 8
  open http://localhost:3939 || true
fi
echo " Trong thu muc ~/custom-at-bot, bam dup:"
echo "   xem-log.command        - xem bot dang lam gi"
echo "   khoi-dong-lai.command  - khoi dong lai bot"
echo "   dang-nhap-lai.command  - quet QR dang nhap Zalo lai"
echo " Cap nhat bot: chay lai dung lenh cai nay."
echo " Luu y: Mac ngu thi bot dung theo, dung cho Mac ngu khi dang test."
echo "=============================================="
`;
}

/**
 * Double-click installer for macOS: opens in Terminal, fetches install-mac.sh and runs it.
 * First open needs right-click > Open because macOS blocks downloaded files.
 */
function installMacCommand(site: string) {
  return [
    "#!/bin/bash",
    'echo "=============================================="',
    'echo "   CAI BOT ZALO CUSTOM AT (Mac)"',
    'echo "=============================================="',
    'echo "-> Dang tai file cai..."',
    `curl -fsSL "${site}/cai-bot/install-mac.sh" -o /tmp/cai-bot-mac.sh`,
    'if [ ! -s /tmp/cai-bot-mac.sh ]; then',
    '  echo "KHONG TAI DUOC FILE CAI. Kiem tra mang roi mo lai file nay."',
    '  read -rp "Bam Enter de dong..." _',
    '  exit 1',
    'fi',
    'bash /tmp/cai-bot-mac.sh',
    'echo ""',
    'read -rp "Bam Enter de dong cua so nay..." _',
    "",
  ].join("\n");
}

export const Route = createFileRoute("/cai-bot/$file")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const headers = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };
        if (params.file === "install.ps1") return new Response(installPs1(new URL(request.url).origin), { headers });
        if (params.file === "cai-bot.cmd")
          return new Response(installCmd(new URL(request.url).origin), {
            headers: { "content-type": "application/octet-stream", "content-disposition": 'attachment; filename="cai-bot.cmd"', "cache-control": "no-store" },
          });
        if (params.file === "install.sh") return new Response(installScript(new URL(request.url).origin), { headers });
        if (params.file === "install-mac.sh") return new Response(installMac(new URL(request.url).origin), { headers });
        if (params.file === "cai-bot-mac.command")
          return new Response(installMacCommand(new URL(request.url).origin), {
            headers: { "content-type": "application/octet-stream", "content-disposition": 'attachment; filename="cai-bot-mac.command"', "cache-control": "no-store" },
          });
        if (params.file === "bot.mjs") return new Response((await import("../../zalo-bot/bot.mjs?raw")).default, { headers });
        if (params.file === "guard.mjs") return new Response((await import("../../zalo-bot/guard.mjs?raw")).default, { headers });
        if (params.file === "archives.mjs") return new Response((await import("../../zalo-bot/archives.mjs?raw")).default, { headers });
        if (params.file === "welcome.mjs") return new Response((await import("../../zalo-bot/welcome.mjs?raw")).default, { headers });
        if (params.file === "package.json") return new Response((await import("../../zalo-bot/package.json?raw")).default, { headers: { ...headers, "content-type": "application/json" } });
        return new Response("Không có file này", { status: 404 });
      },
    },
  },
});
