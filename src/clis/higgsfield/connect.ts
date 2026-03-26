/**
 * Browser connection helpers for Higgsfield.ai CLI.
 */
import { cli, Strategy } from '../../registry.js';
import * as os from 'node:os';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { execSync } from 'node:child_process';

const BROWSERS: Record<string, { name: string; paths: Record<string, string[]> }> = {
  chrome: {
    name: 'Google Chrome',
    paths: {
      darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
      linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'],
      win32: ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'],
    },
  },
  brave: {
    name: 'Brave Browser',
    paths: {
      darwin: ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'],
      linux: ['/usr/bin/brave-browser'],
      win32: ['C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'],
    },
  },
  edge: {
    name: 'Microsoft Edge',
    paths: {
      darwin: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
      linux: ['/usr/bin/microsoft-edge'],
      win32: ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'],
    },
  },
};

function findBrowserPath(browser: string): string | null {
  const info = BROWSERS[browser];
  if (!info) return null;
  const platform = os.platform();
  const candidates = info.paths[platform] || [];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function listAvailableBrowsers(): Array<{ key: string; name: string; path: string }> {
  const results: Array<{ key: string; name: string; path: string }> = [];
  for (const [key, info] of Object.entries(BROWSERS)) {
    const p = findBrowserPath(key);
    if (p) results.push({ key, name: info.name, path: p });
  }
  return results;
}

function listChromeProfiles(): Array<{ name: string; dir: string }> {
  const platform = os.platform();
  let baseDir: string;
  if (platform === 'darwin') {
    baseDir = path.join(os.homedir(), 'Library', 'Application Support', 'Google', 'Chrome');
  } else if (platform === 'linux') {
    baseDir = path.join(os.homedir(), '.config', 'google-chrome');
  } else if (platform === 'win32') {
    baseDir = path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'User Data');
  } else {
    return [];
  }

  if (!fs.existsSync(baseDir)) return [];

  const profiles: Array<{ name: string; dir: string }> = [];
  try {
    const entries = fs.readdirSync(baseDir);
    for (const entry of entries) {
      if (entry === 'Default' || entry.startsWith('Profile ')) {
        const prefsPath = path.join(baseDir, entry, 'Preferences');
        if (fs.existsSync(prefsPath)) {
          try {
            const prefs = JSON.parse(fs.readFileSync(prefsPath, 'utf-8'));
            const name = prefs.profile?.name || entry;
            profiles.push({ name, dir: path.join(baseDir, entry) });
          } catch {
            profiles.push({ name: entry, dir: path.join(baseDir, entry) });
          }
        }
      }
    }
  } catch {}
  return profiles;
}

cli({
  site: 'higgsfield',
  name: 'browsers',
  description: 'List available browsers and Chrome profiles for connection',
  strategy: Strategy.PUBLIC,
  browser: false,
  args: [],
  columns: ['type', 'name', 'detail'],
  func: async () => {
    const rows: Array<{ type: string; name: string; detail: string }> = [];

    const browsers = listAvailableBrowsers();
    for (const b of browsers) {
      rows.push({ type: 'browser', name: b.name, detail: b.path });
    }

    const profiles = listChromeProfiles();
    for (const p of profiles) {
      rows.push({ type: 'profile', name: p.name, detail: p.dir });
    }

    rows.push({ type: 'method', name: 'Extension (default)', detail: 'Install extension in Chrome -> auto-connects' });
    rows.push({ type: 'method', name: 'CDP Direct', detail: 'Set OPENCLI_CDP_ENDPOINT=http://127.0.0.1:9222' });

    return rows;
  },
});

cli({
  site: 'higgsfield',
  name: 'launch',
  description: 'Launch a browser with remote debugging for CDP connection',
  strategy: Strategy.PUBLIC,
  browser: false,
  args: [
    { name: 'browser', positional: true, default: 'chrome', help: 'Browser to launch: chrome, brave, edge' },
    { name: 'profile', help: 'Chrome profile name to use' },
    { name: 'port', type: 'int', default: 9222, help: 'Remote debugging port' },
  ],
  columns: ['field', 'value'],
  func: async (_page, args) => {
    const browserKey = String(args.browser || 'chrome').toLowerCase();
    const port = Number(args.port || 9222);

    const browserPath = findBrowserPath(browserKey);
    if (!browserPath) {
      const available = listAvailableBrowsers();
      const names = available.map(b => b.key).join(', ');
      return [{ field: 'error', value: `Browser "${browserKey}" not found. Available: ${names}` }];
    }

    const launchArgs = [`--remote-debugging-port=${port}`, '--no-first-run'];

    if (args.profile) {
      const profiles = listChromeProfiles();
      const match = profiles.find(p =>
        p.name.toLowerCase().includes(String(args.profile).toLowerCase())
      );
      if (match) {
        const userDataDir = path.dirname(match.dir);
        const profileDir = path.basename(match.dir);
        launchArgs.push(`--user-data-dir=${userDataDir}`);
        launchArgs.push(`--profile-directory=${profileDir}`);
      } else {
        return [{ field: 'error', value: `Profile "${args.profile}" not found. Run "opencli higgsfield browsers" to see profiles.` }];
      }
    }

    const cmd = `"${browserPath}" ${launchArgs.join(' ')} &`;
    try {
      execSync(cmd, { stdio: 'ignore', shell: '/bin/sh' });
    } catch {}

    await new Promise(r => setTimeout(r, 2000));

    return [
      { field: 'Browser', value: BROWSERS[browserKey]?.name ?? browserKey },
      { field: 'Debug Port', value: String(port) },
      { field: 'Profile', value: args.profile ? String(args.profile) : '(default)' },
      { field: '', value: '' },
      { field: 'Connect with', value: `OPENCLI_CDP_ENDPOINT=http://127.0.0.1:${port} opencli higgsfield me` },
      { field: 'Or set env', value: `export OPENCLI_CDP_ENDPOINT=http://127.0.0.1:${port}` },
    ];
  },
});

cli({
  site: 'higgsfield',
  name: 'setup',
  description: 'Setup guide for connecting to Higgsfield.ai',
  strategy: Strategy.PUBLIC,
  browser: false,
  args: [],
  columns: ['step', 'instruction'],
  func: async () => {
    const browsers = listAvailableBrowsers();
    const profiles = listChromeProfiles();
    const extPath = path.resolve('extension');

    const rows = [
      { step: '1', instruction: 'CHOOSE A CONNECTION METHOD' },
      { step: '', instruction: '' },
      { step: 'A', instruction: 'Method A: Chrome Extension (Recommended)' },
      { step: 'A.1', instruction: 'Open Chrome -> chrome://extensions -> Enable Developer Mode' },
      { step: 'A.2', instruction: `Click "Load unpacked" -> select: ${extPath}` },
      { step: 'A.3', instruction: 'Log into higgsfield.ai in Chrome' },
      { step: 'A.4', instruction: 'Test: opencli higgsfield me' },
      { step: '', instruction: '' },
      { step: 'B', instruction: 'Method B: CDP Direct (Any Chromium browser)' },
    ];

    if (browsers.length > 0) {
      rows.push({ step: 'B.1', instruction: `Available browsers: ${browsers.map(b => b.key).join(', ')}` });
      rows.push({ step: 'B.2', instruction: `Launch: opencli higgsfield launch ${browsers[0].key}` });
    } else {
      rows.push({ step: 'B.1', instruction: 'Launch Chrome with: google-chrome --remote-debugging-port=9222' });
    }

    rows.push({ step: 'B.3', instruction: 'Log into higgsfield.ai in the launched browser' });
    rows.push({ step: 'B.4', instruction: 'Set env: export OPENCLI_CDP_ENDPOINT=http://127.0.0.1:9222' });
    rows.push({ step: 'B.5', instruction: 'Test: opencli higgsfield me' });

    if (profiles.length > 0) {
      rows.push({ step: '', instruction: '' });
      rows.push({ step: 'TIP', instruction: `Found ${profiles.length} Chrome profile(s): ${profiles.map(p => p.name).join(', ')}` });
      rows.push({ step: '', instruction: 'Use --profile: opencli higgsfield launch chrome --profile "Profile Name"' });
    }

    return rows;
  },
});
