#!/usr/bin/env node
/**
 * Cross-workspace Windows-safe GlobalQA setup & run launcher.
 * Invokes Node CLIs directly (bypassing node_modules/.bin/*.cmd shims) so
 * paths containing special characters like '&' or spaces always work, and
 * auto-repairs workspace junctions after folder renames or moves.
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const WORKSPACE_LINKS = [
  { link: 'node_modules/@globalqa/shared', target: 'packages/shared' },
  { link: 'node_modules/@globalqa/supabase', target: 'packages/supabase' },
  { link: 'node_modules/@globalqa/web', target: 'apps/web' },
  { link: 'node_modules/@globalqa/mobile', target: 'apps/mobile' },
];

const CLI_BINS = {
  tsc: 'node_modules/typescript/bin/tsc',
  next: 'node_modules/next/dist/bin/next',
  vitest: 'node_modules/vitest/vitest.mjs',
  expo: 'node_modules/expo/bin/cli',
};

function parseArgs(argv) {
  const opts = {
    mode: 'web',
    port: 3000,
    rebuild: false,
    openBrowser: true,
    tunnel: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('-') && i === 0) {
      opts.mode = arg.toLowerCase();
    } else if (arg === '--rebuild') {
      opts.rebuild = true;
    } else if (arg === '--no-open') {
      opts.openBrowser = false;
    } else if (arg === '--tunnel' && argv[i + 1]) {
      opts.tunnel = argv[++i].toLowerCase();
    } else if (arg === '--port' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) opts.port = parsed;
    } else if (arg === '-h' || arg === '--help') {
      opts.mode = 'help';
    }
  }
  return opts;
}

function pathExistsIncludingBrokenLinks(targetPath) {
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch {
    return false;
  }
}

function removeStalePath(targetPath) {
  for (const fn of [
    () => fs.rmdirSync(targetPath),
    () => fs.unlinkSync(targetPath),
    () => fs.rmSync(targetPath, { recursive: true, force: true }),
  ]) {
    if (!pathExistsIncludingBrokenLinks(targetPath)) return;
    try {
      fn();
    } catch {
      // Try next removal strategy
    }
  }
  if (pathExistsIncludingBrokenLinks(targetPath) && process.platform === 'win32') {
    execFileSync('cmd.exe', ['/c', 'rmdir', targetPath], { stdio: 'ignore' });
  }
}

function runNodeCli(relBinPath, args, cwd, label) {
  const absBin = path.join(ROOT_DIR, relBinPath);
  if (!fs.existsSync(absBin)) {
    throw new Error(`Missing CLI binary: ${absBin}. Run "npm install --legacy-peer-deps" first.`);
  }
  console.log(`\n==> ${label}`);
  const result = spawnSync(process.execPath, [absBin, ...args], {
    cwd,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status}`);
  }
}

function ensureDependenciesAndLinks() {
  const nmDir = path.join(ROOT_DIR, 'node_modules');
  if (!fs.existsSync(nmDir)) {
    console.log('\n==> node_modules missing — installing dependencies...');
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const install = spawnSync(npmCmd, ['install', '--legacy-peer-deps'], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if (install.status !== 0) {
      throw new Error('Dependency installation failed.');
    }
  }

  let repaired = 0;
  for (const { link, target } of WORKSPACE_LINKS) {
    const absLink = path.join(ROOT_DIR, link);
    const absTarget = path.resolve(ROOT_DIR, target);
    fs.mkdirSync(path.dirname(absLink), { recursive: true });

    let valid = false;
    try {
      fs.lstatSync(absLink);
      if (fs.existsSync(absLink)) {
        const realTarget = path.resolve(fs.realpathSync(absLink));
        valid =
          process.platform === 'win32'
            ? realTarget.toLowerCase() === absTarget.toLowerCase()
            : realTarget === absTarget;
      }
    } catch {
      valid = false;
    }

    if (!valid) {
      if (pathExistsIncludingBrokenLinks(absLink)) {
        removeStalePath(absLink);
      }
      fs.symlinkSync(absTarget, absLink, process.platform === 'win32' ? 'junction' : 'dir');
      repaired++;
    }
  }

  if (repaired > 0) {
    console.log(`Repaired ${repaired} workspace junction(s) to ${ROOT_DIR}`);
  }
}

function parseEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq > 0) {
      vars[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }
  return vars;
}

function ensureEnvFiles() {
  const pairs = [
    ['apps/web/.env.example', 'apps/web/.env.local'],
    ['apps/mobile/.env.example', 'apps/mobile/.env'],
  ];
  for (const [exampleRel, targetRel] of pairs) {
    const exampleAbs = path.join(ROOT_DIR, exampleRel);
    const targetAbs = path.join(ROOT_DIR, targetRel);
    if (!fs.existsSync(targetAbs) && fs.existsSync(exampleAbs)) {
      fs.copyFileSync(exampleAbs, targetAbs);
      console.log(`Created ${targetRel} from ${exampleRel} — fill in your Supabase keys.`);
    }
  }

  const webEnv = parseEnvFile(path.join(ROOT_DIR, 'apps/web/.env.local'));
  const backendMode = (webEnv.NEXT_PUBLIC_BACKEND_MODE || 'local').toLowerCase();
  const dataDir = webEnv.LOCAL_DATA_DIR
    ? path.resolve(webEnv.LOCAL_DATA_DIR)
    : path.join(ROOT_DIR, 'data');

  if (backendMode === 'local') {
    console.log(`Backend Mode: Local-PC PostgreSQL + Disk Storage (${dataDir})`);
    if (!webEnv.LOCAL_AUTH_SECRET || webEnv.LOCAL_AUTH_SECRET.includes('replace-with')) {
      console.warn('Warning: LOCAL_AUTH_SECRET is not set cleanly in apps/web/.env.local.');
    }
    return webEnv;
  }

  const hasPublicSupabase =
    Boolean(webEnv.NEXT_PUBLIC_SUPABASE_URL) &&
    !webEnv.NEXT_PUBLIC_SUPABASE_URL.includes('your-project-ref') &&
    Boolean(webEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
    !webEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY.includes('your-supabase-anon-key');

  if (!hasPublicSupabase) {
    console.warn('Warning: apps/web/.env.local still has placeholder Supabase URL/anon key.');
  } else {
    console.log('Supabase public credentials: configured in apps/web/.env.local');
  }

  const serviceKey = webEnv.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!serviceKey || serviceKey.includes('your-supabase-service-role-key')) {
    console.log(
      'Note: SUPABASE_SERVICE_ROLE_KEY is not set yet (optional for browsing; required for /admin actions & account deletion).'
    );
  }
  return webEnv;
}

function getNewestMtimeMs(entryPath) {
  if (!fs.existsSync(entryPath)) return 0;
  const stat = fs.statSync(entryPath);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = stat.mtimeMs;
  for (const item of fs.readdirSync(entryPath, { withFileTypes: true })) {
    if (item.name === 'node_modules' || item.name === '.next' || item.name === 'dist') continue;
    newest = Math.max(newest, getNewestMtimeMs(path.join(entryPath, item.name)));
  }
  return newest;
}

function needsWebRebuild() {
  const buildIdPath = path.join(ROOT_DIR, 'apps/web/.next/BUILD_ID');
  if (!fs.existsSync(buildIdPath)) return true;
  const buildTime = fs.statSync(buildIdPath).mtimeMs;
  const watchedPaths = [
    'apps/web/.env.local',
    'apps/web/next.config.ts',
    'apps/web/src',
    'packages/shared/src',
    'packages/supabase/src',
  ];
  return watchedPaths.some((rel) => getNewestMtimeMs(path.join(ROOT_DIR, rel)) > buildTime);
}

function buildWorkspaces() {
  runNodeCli(CLI_BINS.tsc, ['-p', 'tsconfig.json'], path.join(ROOT_DIR, 'packages/shared'), 'Build @globalqa/shared');
  runNodeCli(CLI_BINS.tsc, ['-p', 'tsconfig.json'], path.join(ROOT_DIR, 'packages/supabase'), 'Build @globalqa/supabase');
}

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    socket.setTimeout(800);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function openUrl(url) {
  if (process.platform === 'win32') {
    execFileSync('cmd.exe', ['/c', 'start', '', url], { stdio: 'ignore' });
  } else if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

async function ensureCloudflaredBinary() {
  if (process.platform === 'win32') {
    const check = spawnSync('where.exe', ['cloudflared'], { encoding: 'utf8' });
    if (check.status === 0 && check.stdout.trim()) {
      return check.stdout.trim().split(/\r?\n/)[0];
    }
  } else {
    const check = spawnSync('which', ['cloudflared'], { encoding: 'utf8' });
    if (check.status === 0 && check.stdout.trim()) {
      return check.stdout.trim().split(/\r?\n/)[0];
    }
  }

  const toolsDir = path.join(ROOT_DIR, 'tools');
  const localBin = path.join(toolsDir, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
  if (fs.existsSync(localBin)) {
    return localBin;
  }

  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error('Please install "cloudflared" and ensure it is on your PATH.');
  }

  console.log('\n==> Downloading official Cloudflare Tunnel (cloudflared) to tools/cloudflared.exe...');
  fs.mkdirSync(toolsDir, { recursive: true });
  const downloadUrl =
    'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
  const res = await fetch(downloadUrl);
  if (!res.ok) {
    throw new Error(`Failed to download cloudflared (${res.status} ${res.statusText}).`);
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(localBin, bytes);
  console.log(`Downloaded cloudflared (${Math.round(bytes.length / (1024 * 1024))} MB).`);
  return localBin;
}

async function waitForHealth(port) {
  for (let attempt = 0; attempt < 45; attempt++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) return true;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function waitAndOpenBrowser(port) {
  const url = `http://localhost:${port}`;
  if (await waitForHealth(port)) {
    console.log(`\nGlobalQA is live at ${url} — opening browser...`);
    openUrl(url);
  }
}

async function waitAndOpenTunnelBrowser(publicUrl, port) {
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      const res = await fetch(`${publicUrl}/api/health`);
      if (res.ok) {
        openUrl(publicUrl);
        return;
      }
    } catch {
      // DNS propagation still settling on local resolver
    }
  }
  console.log('Local DNS is still propagating the trycloudflare URL; opening localhost in browser.');
  openUrl(`http://localhost:${port}`);
}

function startCloudflareTunnel(cloudflaredBin, port, tunnelToken, dataDir, openBrowser) {
  const args = tunnelToken
    ? ['tunnel', '--no-autoupdate', 'run', '--token', tunnelToken]
    : ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`];

  console.log(`\n==> Starting Cloudflare Tunnel -> http://127.0.0.1:${port}`);
  const tunnel = spawn(cloudflaredBin, args, {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let printedUrl = false;
  const handleOutput = (chunk) => {
    const text = chunk.toString();
    const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (match && !printedUrl) {
      printedUrl = true;
      const publicUrl = match[0];
      console.log('\n==============================================================');
      console.log('  GLOBALQA IS LIVE ON YOUR PC & ACCESSIBLE GLOBALLY!');
      console.log(`  Local URL   : http://localhost:${port}`);
      console.log(`  Global URL  : ${publicUrl}`);
      console.log(`  Mobile API  : Set EXPO_PUBLIC_WEB_API_URL=${publicUrl}`);
      console.log(`  PC Storage  : ${dataDir}`);
      console.log('  Note        : Keep this window open while sharing globally.');
      console.log('==============================================================\n');
      if (openBrowser) void waitAndOpenTunnelBrowser(publicUrl, port);
    }
  };

  tunnel.stdout?.on('data', handleOutput);
  tunnel.stderr?.on('data', (chunk) => {
    handleOutput(chunk);
    const line = chunk.toString();
    if (/ERR|failed|error/i.test(line) && !/trycloudflare/i.test(line)) {
      process.stderr.write(`[cloudflared] ${line}`);
    }
  });

  return tunnel;
}

function findTailscaleBinary() {
  if (process.platform === 'win32') {
    const check = spawnSync('where.exe', ['tailscale'], { encoding: 'utf8' });
    if (check.status === 0 && check.stdout.trim()) {
      return check.stdout.trim().split(/\r?\n/)[0];
    }
    const candidates = [
      'C:\\Program Files\\Tailscale\\tailscale.exe',
      'C:\\Program Files (x86)\\Tailscale\\tailscale.exe',
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
  } else {
    const check = spawnSync('which', ['tailscale'], { encoding: 'utf8' });
    if (check.status === 0 && check.stdout.trim()) {
      return check.stdout.trim().split(/\r?\n/)[0];
    }
  }
  return null;
}

function readTailscaleStatus(bin) {
  const res = spawnSync(bin, ['status', '--json'], { encoding: 'utf8' });
  if (res.status !== 0 || !res.stdout.trim()) return null;
  try {
    return JSON.parse(res.stdout);
  } catch {
    return null;
  }
}

async function ensureTailscaleReady() {
  let bin = findTailscaleBinary();
  if (!bin) {
    if (process.platform === 'win32') {
      console.log('\n==> Tailscale not found — installing Tailscale for permanent https://*.ts.net URL...');
      console.log('    Please approve the Windows installation prompt if asked.');
      spawnSync(
        'winget',
        [
          'install',
          '--id',
          'Tailscale.Tailscale',
          '-e',
          '--accept-source-agreements',
          '--accept-package-agreements',
        ],
        { stdio: 'inherit' }
      );
      bin = findTailscaleBinary();
    }
    if (!bin) {
      throw new Error(
        'Tailscale is not installed. Install free Tailscale from https://tailscale.com/download/windows and re-run Start-GlobalQA-Global.cmd (or use --tunnel cloudflare).'
      );
    }
  }

  let status = readTailscaleStatus(bin);
  if (!status || status.BackendState !== 'Running') {
    console.log('\n==> Signing into Tailscale (only needed once — complete login in browser)...');
    const up = spawnSync(bin, ['up'], { stdio: 'inherit' });
    if (up.status !== 0) {
      throw new Error('Tailscale login did not complete. Please sign into Tailscale and try again.');
    }
    status = readTailscaleStatus(bin);
  }

  const rawDns = status?.Self?.DNSName ? String(status.Self.DNSName) : '';
  const dnsName = rawDns.replace(/\.+$/, '');
  if (!dnsName) {
    throw new Error(
      'Could not read your Tailscale MagicDNS hostname. Ensure MagicDNS is enabled in Tailscale Admin Console -> DNS.'
    );
  }
  return { bin, publicUrl: `https://${dnsName}` };
}

function startTailscaleFunnel(tailscaleInfo, port, dataDir, openBrowser) {
  console.log(`\n==> Starting Tailscale Funnel -> ${tailscaleInfo.publicUrl}`);
  const tunnel = spawn(tailscaleInfo.bin, ['funnel', String(port)], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let announced = false;
  let consentOpened = false;
  const announceLive = () => {
    if (announced) return;
    announced = true;
    console.log('\n==============================================================');
    console.log('  GLOBALQA IS LIVE ON YOUR PC WITH A PERMANENT FIXED URL!');
    console.log(`  Permanent URL : ${tailscaleInfo.publicUrl}`);
    console.log(`  Local URL     : http://localhost:${port}`);
    console.log(`  Mobile API    : Set EXPO_PUBLIC_WEB_API_URL=${tailscaleInfo.publicUrl}`);
    console.log(`  PC Storage    : ${dataDir}`);
    console.log('  Note          : Same URL forever while this window is running.');
    console.log('==============================================================\n');
    if (openBrowser) openUrl(tailscaleInfo.publicUrl);
  };

  const inspectChunk = (chunk, isErr) => {
    const text = chunk.toString();
    const consentMatch = text.match(/https:\/\/login\.tailscale\.com\/[^\s]+/i);
    if (consentMatch && !consentOpened) {
      consentOpened = true;
      console.log('\n[Tailscale Funnel One-Time Permission Required]');
      console.log(`Open and approve Funnel in your browser: ${consentMatch[0]}`);
      if (openBrowser) openUrl(consentMatch[0]);
    }
    if (/Available on the internet|Serving https:\/\/|Press Ctrl\+C/i.test(text)) {
      announceLive();
    }
    if (isErr && text.trim()) {
      process.stderr.write(`[tailscale] ${text}`);
    }
  };

  tunnel.stdout?.on('data', (c) => inspectChunk(c, false));
  tunnel.stderr?.on('data', (c) => inspectChunk(c, true));

  // Fallback announcement if Tailscale starts silently without printing banner keywords
  setTimeout(() => {
    if (!tunnel.killed && !consentOpened && !announced) {
      announceLive();
    }
  }, 3000);

  return tunnel;
}

function resolveTunnelProvider(opts, webEnv) {
  if (opts.tunnel === 'cloudflare' || opts.tunnel === 'tailscale') return opts.tunnel;
  const envProvider = (webEnv.TUNNEL_PROVIDER || '').toLowerCase();
  if (envProvider === 'cloudflare' || envProvider === 'tailscale') return envProvider;
  if (webEnv.CLOUDFLARE_TUNNEL_TOKEN) return 'cloudflare';
  return 'tailscale';
}

async function startWebServer(mode, opts, webEnv) {
  const webDir = path.join(ROOT_DIR, 'apps/web');
  const isDev = mode === 'dev' || mode === 'global-dev';
  const withTunnel = mode === 'global' || mode === 'global-dev';
  const dataDir = webEnv.LOCAL_DATA_DIR
    ? path.resolve(webEnv.LOCAL_DATA_DIR)
    : path.join(ROOT_DIR, 'data');

  const provider = withTunnel ? resolveTunnelProvider(opts, webEnv) : null;
  const cloudflaredBin = provider === 'cloudflare' ? await ensureCloudflaredBinary() : null;
  const tailscaleInfo = provider === 'tailscale' ? await ensureTailscaleReady() : null;
  let nextChild = null;

  if (await isPortOpen(opts.port)) {
    console.log(`\nPort ${opts.port} is already listening at http://localhost:${opts.port}`);
    if (!withTunnel && opts.openBrowser) openUrl(`http://localhost:${opts.port}`);
  } else {
    if (!isDev && (opts.rebuild || needsWebRebuild())) {
      runNodeCli(CLI_BINS.next, ['build'], webDir, 'Build @globalqa/web production bundle');
    }

    const nextArgs = isDev ? ['dev', '-p', String(opts.port)] : ['start', '-p', String(opts.port)];
    console.log(`\n==> Starting GlobalQA (${mode}) on http://localhost:${opts.port}`);
    nextChild = spawn(process.execPath, [path.join(ROOT_DIR, CLI_BINS.next), ...nextArgs], {
      cwd: webDir,
      stdio: 'inherit',
    });

    if (!withTunnel && opts.openBrowser) {
      void waitAndOpenBrowser(opts.port);
    } else if (withTunnel) {
      await waitForHealth(opts.port);
    }
  }

  let tunnelChild = null;
  if (provider === 'tailscale' && tailscaleInfo) {
    tunnelChild = startTailscaleFunnel(tailscaleInfo, opts.port, dataDir, opts.openBrowser);
  } else if (provider === 'cloudflare' && cloudflaredBin) {
    tunnelChild = startCloudflareTunnel(
      cloudflaredBin,
      opts.port,
      webEnv.CLOUDFLARE_TUNNEL_TOKEN || '',
      dataDir,
      opts.openBrowser
    );
  }

  const cleanup = () => {
    if (tunnelChild && !tunnelChild.killed) tunnelChild.kill();
    if (nextChild && !nextChild.killed) nextChild.kill();
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  if (tunnelChild) {
    await new Promise((resolve) => tunnelChild.on('exit', resolve));
    cleanup();
    return;
  }

  if (nextChild) {
    const exitCode = await new Promise((resolve) => {
      nextChild.on('exit', (code) => resolve(code ?? 0));
    });
    if (exitCode !== 0) {
      throw new Error(`Next.js exited with code ${exitCode}`);
    }
  }
}

function backupLocalData(webEnv) {
  const dataDir = webEnv.LOCAL_DATA_DIR
    ? path.resolve(webEnv.LOCAL_DATA_DIR)
    : path.join(ROOT_DIR, 'data');
  const pgDir = path.join(dataDir, 'pgdata');
  const uploadsDir = path.join(dataDir, 'uploads');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destDir = path.join(dataDir, 'backups', stamp);
  fs.mkdirSync(destDir, { recursive: true });
  if (fs.existsSync(pgDir)) fs.cpSync(pgDir, path.join(destDir, 'pgdata'), { recursive: true });
  if (fs.existsSync(uploadsDir)) fs.cpSync(uploadsDir, path.join(destDir, 'uploads'), { recursive: true });
  console.log(`\nBackup created on your PC at:\n  ${destDir}`);
}

function runChecks() {
  runNodeCli(CLI_BINS.tsc, ['--noEmit'], path.join(ROOT_DIR, 'apps/mobile'), 'Typecheck @globalqa/mobile');
  runNodeCli(CLI_BINS.tsc, ['--noEmit'], path.join(ROOT_DIR, 'apps/web'), 'Typecheck @globalqa/web');
  runNodeCli(CLI_BINS.vitest, ['run'], path.join(ROOT_DIR, 'packages/shared'), 'Test @globalqa/shared');
  runNodeCli(CLI_BINS.vitest, ['run'], path.join(ROOT_DIR, 'apps/mobile'), 'Test @globalqa/mobile');
  runNodeCli(CLI_BINS.vitest, ['run'], path.join(ROOT_DIR, 'apps/web'), 'Test @globalqa/web');
  runNodeCli(CLI_BINS.vitest, ['run', 'tests/db'], ROOT_DIR, 'Test PostgreSQL migrations & reputation engine');
}

function printHelp() {
  console.log(`
GlobalQA Setup & Run Launcher

Usage:
  Start-GlobalQA.cmd [mode] [options]
  node scripts/run-globalqa.mjs [mode] [options]

Modes:
  web         Repair links, build if needed, start local PC web app (default)
  global      Start local PC web app + fixed permanent Tailscale Funnel (or Cloudflare)
  global-dev  Start Next.js dev server + public tunnel
  dev         Repair links, build shared packages, start Next.js dev server
  build       Build shared packages and web production bundle
  mobile      Repair links and start Expo Android dev server
  backup      Snapshot PC database and uploaded files to data/backups/
  check       Run workspace typechecks, unit tests, and PostgreSQL DB tests

Options:
  --port <num>              Override web server port (default: 3000)
  --tunnel <provider>       Tunnel provider: tailscale (fixed URL) or cloudflare
  --rebuild                 Force Next.js production rebuild before starting
  --no-open                 Do not automatically open the browser
`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.mode === 'help') {
    printHelp();
    return;
  }

  ensureDependenciesAndLinks();
  const webEnv = ensureEnvFiles();

  if (opts.mode === 'backup') {
    backupLocalData(webEnv);
    return;
  }

  if (opts.mode === 'mobile') {
    buildWorkspaces();
    runNodeCli(CLI_BINS.expo, ['start'], path.join(ROOT_DIR, 'apps/mobile'), 'Start Expo Mobile Dev Server');
    return;
  }

  buildWorkspaces();

  if (opts.mode === 'build') {
    runNodeCli(CLI_BINS.next, ['build'], path.join(ROOT_DIR, 'apps/web'), 'Build @globalqa/web production bundle');
    return;
  }

  if (opts.mode === 'check') {
    runChecks();
    console.log('\nAll GlobalQA setup checks and tests passed!');
    return;
  }

  if (opts.mode === 'web' || opts.mode === 'dev' || opts.mode === 'global' || opts.mode === 'global-dev') {
    await startWebServer(opts.mode, opts, webEnv);
    return;
  }

  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(`\n[GlobalQA Error] ${err.message}`);
  process.exit(1);
});
