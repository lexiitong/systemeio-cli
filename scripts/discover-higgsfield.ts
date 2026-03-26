/**
 * API Discovery Script for Higgsfield.ai
 *
 * Usage: npx tsx scripts/discover-higgsfield.ts
 *
 * This script connects to your browser session, navigates to higgsfield.ai,
 * and intercepts XHR/fetch calls to discover the internal API.
 *
 * Prerequisites:
 * 1. Open Chrome and log into higgsfield.ai
 * 2. Have the OpenCLI extension installed OR use CDP mode
 */
import { BrowserBridge } from '../src/browser/mcp.js';
import * as fs from 'node:fs';

const BASE = 'https://higgsfield.ai';
const DASHBOARD_URL = `${BASE}/image/nano_banana_2`;
const SITE_KEY = 'higgsfield';

// Candidate API endpoints to probe
const ENDPOINTS_TO_PROBE = [
  // User / account
  '/api/user',
  '/api/users/me',
  '/api/me',
  '/api/account',
  '/api/profile',
  '/api/auth/session',
  '/api/v1/user',
  '/api/v1/me',

  // Credits / billing
  '/api/credits',
  '/api/balance',
  '/api/subscription',
  '/api/billing',
  '/api/v1/credits',
  '/api/v1/balance',

  // Models
  '/api/models',
  '/api/v1/models',
  '/api/generators',

  // Image generation
  '/api/generate',
  '/api/generations',
  '/api/images',
  '/api/v1/generations',
  '/api/v1/images',
  '/api/history',
  '/api/v1/history',

  // Gallery / community
  '/api/gallery',
  '/api/feed',
  '/api/explore',
  '/api/community',
];

async function probe(page: any, url: string): Promise<{
  url: string;
  status: number;
  keys: string[];
  isArray: boolean;
  preview: string;
} | null> {
  try {
    const result = await page.evaluate(`
      (async () => {
        try {
          const res = await fetch('${url}', { credentials: 'include' });
          if (!res.ok) return JSON.stringify({ status: res.status });
          const text = await res.text();
          try {
            const data = JSON.parse(text);
            const keys = typeof data === 'object' && !Array.isArray(data) ? Object.keys(data) : [];
            return JSON.stringify({
              status: res.status,
              keys,
              isArray: Array.isArray(data),
              preview: JSON.stringify(data).substring(0, 500)
            });
          } catch {
            return JSON.stringify({ status: res.status, html: true, preview: text.substring(0, 200) });
          }
        } catch(e) { return JSON.stringify({ error: e.message }); }
      })()
    `) as string;

    const r = JSON.parse(typeof result === 'string' ? result : JSON.stringify(result));
    if (r.status === 200 && !r.html) {
      return {
        url,
        status: 200,
        keys: r.keys || [],
        isArray: r.isArray || false,
        preview: r.preview || '',
      };
    }
  } catch {}
  return null;
}

async function main() {
  const bridge = new BrowserBridge();
  const page = await bridge.connect({ workspace: `${SITE_KEY}-discover` });

  console.log(`Navigating to ${DASHBOARD_URL}...`);
  await page.goto(DASHBOARD_URL);
  await new Promise(r => setTimeout(r, 5000));

  // Phase 1: Intercept network requests to see what the page fetches
  console.log('\n=== Phase 1: Intercepting live network requests ===\n');

  const interceptResult = await page.evaluate(`
    (async () => {
      // Override fetch to capture calls
      const captured = [];
      const origFetch = window.fetch;
      window.__hf_captured = captured;
      window.fetch = async function(...args) {
        const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
        const method = args[1]?.method || 'GET';
        captured.push({ url, method, time: Date.now() });
        return origFetch.apply(this, args);
      };

      // Also intercept XMLHttpRequest
      const origOpen = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function(method, url) {
        captured.push({ url: String(url), method, time: Date.now(), type: 'xhr' });
        return origOpen.apply(this, arguments);
      };

      return JSON.stringify({ installed: true });
    })()
  `) as string;
  console.log('Network interceptor installed.');

  // Navigate again to capture initial page load requests
  console.log('Reloading page to capture requests...');
  await page.goto(DASHBOARD_URL);
  await new Promise(r => setTimeout(r, 8000));

  // Collect captured requests
  const capturedRaw = await page.evaluate(`
    JSON.stringify(window.__hf_captured || [])
  `) as string;

  const captured = JSON.parse(capturedRaw);
  const apiCalls = captured.filter((c: any) =>
    c.url.includes('/api/') ||
    c.url.includes('/v1/') ||
    c.url.includes('/trpc/') ||
    (c.url.startsWith('https://') && !c.url.includes('.js') && !c.url.includes('.css') && !c.url.includes('.png') && !c.url.includes('.svg'))
  );

  if (apiCalls.length > 0) {
    console.log(`\nCaptured ${apiCalls.length} API-like requests:\n`);
    for (const call of apiCalls) {
      console.log(`  ${call.method} ${call.url}`);
    }
  } else {
    console.log('\nNo API calls captured during page load.');
    console.log('The app may use SSR or a different communication pattern.');
  }

  // Phase 2: Probe candidate endpoints
  console.log(`\n=== Phase 2: Probing ${ENDPOINTS_TO_PROBE.length} candidate endpoints ===\n`);

  const working: Array<{
    url: string;
    keys: string[];
    isArray: boolean;
    preview: string;
  }> = [];

  for (const ep of ENDPOINTS_TO_PROBE) {
    const url = `${BASE}${ep}`;
    const result = await probe(page, url);
    if (result) {
      working.push(result);
      console.log(`✓ ${ep}`);
      console.log(`  Keys: [${result.keys.join(', ')}] | Array: ${result.isArray}`);
      console.log(`  ${result.preview.substring(0, 300)}\n`);
    } else {
      console.log(`✗ ${ep}`);
    }
  }

  // Phase 3: Check for tRPC, GraphQL, or other patterns
  console.log('\n=== Phase 3: Checking for tRPC/GraphQL ===\n');

  const specialEndpoints = [
    `${BASE}/api/trpc`,
    `${BASE}/graphql`,
    `${BASE}/api/graphql`,
  ];

  for (const url of specialEndpoints) {
    const result = await probe(page, url);
    if (result) {
      console.log(`✓ ${url}`);
      console.log(`  Preview: ${result.preview.substring(0, 300)}\n`);
    } else {
      console.log(`✗ ${url}`);
    }
  }

  // Phase 4: Check Clerk session for user data
  console.log('\n=== Phase 4: Checking Clerk session data ===\n');
  const clerkData = await page.evaluate(`
    (async () => {
      try {
        // Clerk stores session data in __clerk
        const clerk = window.Clerk || window.__clerk;
        if (clerk) {
          const user = clerk.user;
          const session = clerk.session;
          return JSON.stringify({
            hasClerk: true,
            userId: user?.id,
            email: user?.primaryEmailAddress?.emailAddress,
            firstName: user?.firstName,
            lastName: user?.lastName,
            sessionId: session?.id,
          });
        }
        return JSON.stringify({ hasClerk: false });
      } catch(e) { return JSON.stringify({ error: e.message }); }
    })()
  `) as string;
  console.log('Clerk data:', clerkData);

  // Save results
  console.log(`\n=== Summary: ${working.length}/${ENDPOINTS_TO_PROBE.length} endpoints working ===`);

  const outDir = `.opencli/explore/${SITE_KEY}`;
  fs.mkdirSync(outDir, { recursive: true });
  const results = {
    working,
    captured: apiCalls,
    clerk: JSON.parse(clerkData),
    discoveredAt: new Date().toISOString(),
  };
  fs.writeFileSync(`${outDir}/discovery-results.json`, JSON.stringify(results, null, 2));
  console.log(`\nSaved to ${outDir}/discovery-results.json`);

  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
