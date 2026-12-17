#!/usr/bin/env node
/**
 * Antigravity Windows + WSL2 direct-launch proxy wrapper.
 *
 * Reads live proxy settings from WSL2 Agy Powertools settings.json, resolves the
 * current vEthernet (WSL) IPv4 address if needed, syncs any drifted WSL NAT IP
 * back to settings.json, and spawns Antigravity.exe directly with:
 *   - --remote-debugging-port=0
 *   - --wsl-distro=<distro>
 *   - --proxy-server / --proxy-bypass-list
 *   - HTTP_PROXY / HTTPS_PROXY / ALL_PROXY / NO_PROXY / AGY_POWERTOOLS_PROXY_SPEC
 *   - WSLENV (/u flags so WSL2 language_server & sidecars inherit the exact same proxy)
 *
 * Because AGY_POWERTOOLS_PROXY_SPEC matches Powertools' own specKey format,
 * Powertools recognizes the proxy as active and managed with zero conflict and
 * skips redundant cold-start relaunches.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DEBUG_FLAG = '--remote-debugging-port=0';
const DEFAULT_DISTRO = 'Ubuntu';
const DEFAULT_WSL_HOME = 'root';
const DEFAULT_PROXY_PORT = 7890;
const DEFAULT_PROXY_BYPASS = 'localhost,127.0.0.1,::1';

const SCRUB_ENV_EXACT = new Set([
  'ELECTRON_RUN_AS_NODE',
  'NODE_OPTIONS',
  'NODE_USE_ENV_PROXY',
  'ANTIGRAVITY_LS_ADDRESS',
  'ANTIGRAVITY_CSRF_TOKEN',
  'ANTIGRAVITY_AGENTAPI_EXE',
  'AGY_POWERTOOLS_VERSION'
]);
const SCRUB_ENV_PREFIXES = [
  'ANTIGRAVITY_SIDECAR_',
  'AGY_PROXY_',
  'AGY_RELAUNCH_',
  'AGY_UPDATE_',
  'AGY_SWITCH_',
  'AGY_ONBOARDING_'
];
const CLEAR_PROXY_ENV_UPPER = new Set([
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'ALL_PROXY',
  'NO_PROXY',
  'AGY_POWERTOOLS_PROXY_SPEC'
]);

function parseCliArgs(argv = process.argv.slice(2)) {
  const opts = {
    dryRun: false,
    json: false,
    wslDistro: process.env.AGY_WSL_DISTRO || DEFAULT_DISTRO,
    wslHome: process.env.AGY_WSL_HOME || DEFAULT_WSL_HOME,
    extraArgs: []
  };
  let passthrough = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i] ?? '');
    if (passthrough) {
      if (arg) opts.extraArgs.push(arg);
      continue;
    }
    if (arg === '--') {
      passthrough = true;
      continue;
    }
    if (arg === '--dry-run') {
      opts.dryRun = true;
      continue;
    }
    if (arg === '--json') {
      opts.json = true;
      continue;
    }
    if (arg.startsWith('--wsl-distro=')) {
      opts.wslDistro = arg.slice('--wsl-distro='.length).trim() || DEFAULT_DISTRO;
      continue;
    }
    if (arg.startsWith('--wsl-home=')) {
      opts.wslHome = arg.slice('--wsl-home='.length).trim().replace(/^\/+/, '') || DEFAULT_WSL_HOME;
      continue;
    }
    if (arg) opts.extraArgs.push(arg);
  }
  return opts;
}

function resolveAntigravityExe(env = process.env) {
  const localAppData = env.LOCALAPPDATA || '';
  const progFiles = env.ProgramFiles || env.PROGRAMFILES || '';
  const progFilesX86 = env['ProgramFiles(x86)'] || '';
  const candidates = [
    localAppData && join(localAppData, 'Programs', 'antigravity', 'Antigravity.exe'),
    localAppData && join(localAppData, 'Programs', 'Antigravity', 'Antigravity.exe'),
    progFiles && join(progFiles, 'Antigravity', 'Antigravity.exe'),
    progFiles && join(progFiles, 'antigravity', 'Antigravity.exe'),
    progFilesX86 && join(progFilesX86, 'Antigravity', 'Antigravity.exe')
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return '';
}

function detectWslHostIpv4() {
  const ifaces = networkInterfaces();
  for (const [name, entries] of Object.entries(ifaces)) {
    if (!/wsl/i.test(name) || !Array.isArray(entries)) continue;
    for (const entry of entries) {
      if ((entry.family === 'IPv4' || entry.family === 4) && !entry.internal && entry.address) {
        return entry.address;
      }
    }
  }
  return '';
}

function ensureWslAwake(distro) {
  try {
    spawnSync('wsl.exe', ['-d', distro, '--exec', 'true'], {
      stdio: 'ignore',
      windowsHide: true,
      timeout: 8000
    });
  } catch {}
}

function isWslNatIpv4(host) {
  const match = String(host || '').match(/^172\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const second = Number(match[1]);
  return second >= 16 && second <= 31;
}

function wslSettingsCandidates(distro, wslHome) {
  const cleanHome = String(wslHome || DEFAULT_WSL_HOME).replace(/^[\\/]+|[\\/]+$/g, '').replace(/\//g, '\\');
  const suffix = `${cleanHome}\\.gemini\\antigravity\\plugin_data\\agy-powertools\\settings.json`;
  return [
    `\\\\wsl.localhost\\${distro}\\${suffix}`,
    `\\\\wsl$\\${distro}\\${suffix}`
  ];
}

function readJsonSafe(filePath) {
  try {
    if (!filePath || !existsSync(filePath)) return null;
    const data = JSON.parse(readFileSync(filePath, 'utf8'));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath, obj) {
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n', 'utf8');
  try {
    renameSync(tmp, filePath);
  } catch {
    writeFileSync(filePath, JSON.stringify(obj, null, 2) + '\n', 'utf8');
  }
}

function normalizeBypass(rawBypass) {
  const cleanRaw = typeof rawBypass === 'string' && !/[\x00-\x1f\x7f'"`\\$|&<>]/.test(rawBypass) ? rawBypass : '';
  const seen = new Set();
  const list = [];
  for (const item of ['localhost', '127.0.0.1', '::1', ...cleanRaw.split(/[,;\s]+/)]) {
    const clean = item.trim() === '[::1]' ? '::1' : item.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    const candidate = [...list, clean].join(',');
    if (candidate.length > 480) break;
    seen.add(key);
    list.push(clean);
  }
  const bypass = list.join(',') || DEFAULT_PROXY_BYPASS;
  const chromiumBypass = list.map(item => (item === '::1' ? '[::1]' : item)).join(';');
  return { bypass, chromiumBypass };
}

function buildProxySpec(rawSettings, liveWslIp) {
  const enabled = Boolean(rawSettings?.proxyEnabled);
  const forceHttp1 = Boolean(rawSettings?.proxyForceHttp1);
  const { bypass, chromiumBypass } = normalizeBypass(rawSettings?.proxyBypass);
  if (!enabled) {
    return {
      enabled: false,
      url: '',
      bypass,
      chromiumServer: '',
      chromiumBypass,
      forceHttp1: false,
      specKey: '',
      ipUpdatedFrom: ''
    };
  }

  let rawUrl = typeof rawSettings?.proxyUrl === 'string' ? rawSettings.proxyUrl.trim() : '';
  if (!rawUrl && liveWslIp) {
    rawUrl = `http://${liveWslIp}:${DEFAULT_PROXY_PORT}`;
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      enabled: false,
      url: '',
      bypass,
      chromiumServer: '',
      chromiumBypass,
      forceHttp1: false,
      specKey: '',
      ipUpdatedFrom: ''
    };
  }
  if (!['http:', 'https:', 'socks5:', 'socks5h:'].includes(parsed.protocol) || !parsed.hostname) {
    return {
      enabled: false,
      url: '',
      bypass,
      chromiumServer: '',
      chromiumBypass,
      forceHttp1: false,
      specKey: '',
      ipUpdatedFrom: ''
    };
  }

  let ipUpdatedFrom = '';
  let hostname = parsed.hostname;
  if (liveWslIp && isWslNatIpv4(hostname) && hostname !== liveWslIp) {
    ipUpdatedFrom = hostname;
    hostname = liveWslIp;
  }

  const auth = parsed.username ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ''}@` : '';
  const host = hostname.includes(':') && !hostname.startsWith('[') ? `[${hostname}]` : hostname;
  const port = parsed.port ? `:${parsed.port}` : '';
  const url = `${parsed.protocol}//${auth}${host}${port}`;
  const chromeScheme = parsed.protocol === 'socks5h:' ? 'socks5:' : parsed.protocol;
  const chromiumServer = `${chromeScheme}//${host}${port}`;
  const specKey = `${url}|${bypass}|${forceHttp1 ? 'h1' : 'auto'}`;

  return {
    enabled: true,
    url,
    bypass,
    chromiumServer,
    chromiumBypass,
    forceHttp1,
    specKey,
    ipUpdatedFrom
  };
}

function updateWslEnv(env, proxyEnvKeys, proxyEnabled, forceHttp1) {
  const wslEnvKeys = Object.keys(env).filter(k => k.toUpperCase() === 'WSLENV');
  const wslEnvKey = wslEnvKeys[0] || 'WSLENV';
  const rawExisting = wslEnvKeys.map(k => String(env[k] || '')).filter(Boolean).join(':');
  for (const extraKey of wslEnvKeys.slice(1)) delete env[extraKey];

  const entries = [];
  const seen = new Set();
  for (const rawEntry of rawExisting.split(':')) {
    const trimmed = rawEntry.trim();
    if (!trimmed) continue;
    const varName = trimmed.split('/')[0];
    if (!varName || seen.has(varName)) continue;
    seen.add(varName);
    entries.push(trimmed);
  }

  let next = entries;
  if (proxyEnabled) {
    if (!forceHttp1) {
      next = next.filter(entry => entry.split('/')[0].toUpperCase() !== 'GODEBUG');
    }
    const present = new Set(next.map(entry => entry.split('/')[0]));
    for (const key of proxyEnvKeys) {
      if (!present.has(key)) {
        present.add(key);
        next.push(`${key}/u`);
      }
    }
  } else {
    next = next.filter(entry => {
      const upper = entry.split('/')[0].toUpperCase();
      return !CLEAR_PROXY_ENV_UPPER.has(upper) && upper !== 'GODEBUG';
    });
  }

  if (next.length) {
    env[wslEnvKey] = next.join(':');
  } else if (wslEnvKeys.length) {
    delete env[wslEnvKey];
  }
}

function buildTargetEnv(baseEnv, spec) {
  const env = { ...(baseEnv || {}) };
  for (const key of Object.keys(env)) {
    const upper = key.toUpperCase();
    if (SCRUB_ENV_EXACT.has(upper) || SCRUB_ENV_PREFIXES.some(prefix => upper.startsWith(prefix))) {
      delete env[key];
    }
  }

  if (spec.enabled && spec.url) {
    for (const key of Object.keys(env)) {
      const upper = key.toUpperCase();
      if (CLEAR_PROXY_ENV_UPPER.has(upper) || (spec.forceHttp1 && upper === 'GODEBUG')) {
        delete env[key];
      }
    }
    const proxyEnv = {
      HTTP_PROXY: spec.url,
      HTTPS_PROXY: spec.url,
      ALL_PROXY: spec.url,
      http_proxy: spec.url,
      https_proxy: spec.url,
      all_proxy: spec.url,
      NO_PROXY: spec.bypass,
      no_proxy: spec.bypass,
      AGY_POWERTOOLS_PROXY_SPEC: spec.specKey,
      ...(spec.forceHttp1 ? { GODEBUG: 'http2client=0' } : {})
    };
    Object.assign(env, proxyEnv);
    if (!spec.forceHttp1) {
      for (const key of Object.keys(env)) {
        if (key.toUpperCase() === 'GODEBUG' && env[key] === 'http2client=0') {
          delete env[key];
        }
      }
    }
    updateWslEnv(env, Object.keys(proxyEnv), true, spec.forceHttp1);
    return { env, proxyEnv };
  }

  for (const key of Object.keys(env)) {
    const upper = key.toUpperCase();
    if (CLEAR_PROXY_ENV_UPPER.has(upper) || (upper === 'GODEBUG' && env[key] === 'http2client=0')) {
      delete env[key];
    }
  }
  updateWslEnv(env, [], false, false);
  return { env, proxyEnv: {} };
}

function main() {
  if (process.platform !== 'win32') {
    console.error('This launcher must be executed with Windows node.exe.');
    process.exit(1);
  }

  const opts = parseCliArgs();
  const exe = resolveAntigravityExe(process.env);
  if (!exe) {
    console.error('Antigravity.exe was not found in standard installation directories.');
    process.exit(1);
  }

  let liveWslIp = detectWslHostIpv4();
  if (!liveWslIp) {
    ensureWslAwake(opts.wslDistro);
    liveWslIp = detectWslHostIpv4();
  }

  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const cachePath = join(scriptDir, 'last-proxy-settings.json');

  let settingsPath = '';
  let liveSettings = null;
  for (const candidate of wslSettingsCandidates(opts.wslDistro, opts.wslHome)) {
    const parsed = readJsonSafe(candidate);
    if (parsed) {
      settingsPath = candidate;
      liveSettings = parsed;
      break;
    }
  }

  let settingsSource = 'wsl-powertools';
  if (!liveSettings) {
    liveSettings = readJsonSafe(cachePath);
    settingsSource = liveSettings ? 'local-cache' : 'default-fallback';
  }
  if (!liveSettings) {
    liveSettings = {
      proxyEnabled: Boolean(liveWslIp),
      proxyUrl: liveWslIp ? `http://${liveWslIp}:${DEFAULT_PROXY_PORT}` : '',
      proxyBypass: DEFAULT_PROXY_BYPASS,
      proxyForceHttp1: false
    };
  }

  const spec = buildProxySpec(liveSettings, liveWslIp);

  // Keep Powertools settings.json in sync if Windows reboot changed the WSL2 NAT IP.
  let syncedSettings = false;
  if (!opts.dryRun && spec.enabled && spec.ipUpdatedFrom && settingsPath && liveSettings) {
    try {
      const updated = { ...liveSettings, proxyUrl: spec.url };
      writeJsonAtomic(settingsPath, updated);
      syncedSettings = true;
    } catch {}
  }

  // Persist minimal fallback cache on Windows side in case WSL is slow to mount on boot.
  if (!opts.dryRun && settingsSource === 'wsl-powertools') {
    try {
      writeJsonAtomic(cachePath, {
        proxyEnabled: spec.enabled,
        proxyUrl: spec.url || liveSettings.proxyUrl || '',
        proxyBypass: spec.bypass,
        proxyForceHttp1: spec.forceHttp1
      });
    } catch {}
  }

  const { env: targetEnv, proxyEnv } = buildTargetEnv(process.env, spec);
  const args = [
    DEBUG_FLAG,
    `--wsl-distro=${opts.wslDistro}`,
    ...(spec.enabled ? [`--proxy-server=${spec.chromiumServer}`, `--proxy-bypass-list=${spec.chromiumBypass}`] : []),
    ...opts.extraArgs
  ];

  const summary = {
    exe,
    args,
    liveWslIp,
    settingsSource,
    settingsPath: settingsPath || null,
    syncedSettings,
    proxy: {
      enabled: spec.enabled,
      url: spec.url,
      bypass: spec.bypass,
      forceHttp1: spec.forceHttp1,
      specKey: spec.specKey,
      ipUpdatedFrom: spec.ipUpdatedFrom || null
    },
    proxyEnv,
    WSLENV: targetEnv.WSLENV || ''
  };

  if (opts.dryRun) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  const child = spawn(exe, args, {
    cwd: dirname(exe),
    env: targetEnv,
    detached: true,
    stdio: 'ignore',
    windowsHide: false
  });
  child.on('error', () => {});
  child.unref();

  if (opts.json) {
    console.log(JSON.stringify({ ok: true, pid: child.pid ?? null, ...summary }, null, 2));
  }
}

main();
