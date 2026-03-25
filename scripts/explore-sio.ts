/**
 * Systeme.io API discovery script.
 *
 * Usage: npx tsx scripts/explore-sio.ts
 *
 * This script connects to your authenticated browser session and probes
 * systeme.io's internal API endpoints. Use it to discover new endpoints
 * when building additional CLI adapters.
 *
 * Prerequisites:
 * - Chrome running with OpenCLI extension (or CDP endpoint configured)
 * - Logged into systeme.io
 */
import { BrowserBridge } from '../src/browser/mcp.js';
import * as fs from 'node:fs';

const BASE = 'https://systeme.io';

// Known working API endpoints (discovered via browser DevTools)
const ENDPOINTS_TO_PROBE = [
  // User & account
  '/api/dashboard/user/user-data',
  '/api/dashboard/customer/user-domains',
  '/api/dashboard/customer/settings/payment-page',
  '/api/dashboard/customer/payment-methods/eur',

  // Contacts
  '/api/dashboard/customer/contact/contacts/list?pagination[limit]=10',
  '/api/dashboard/customer/contact/contacts/count',
  '/api/dashboard/customer/contact/fields/list?pagination[limit]=50',
  '/api/dashboard/customer/contact/tags/list?pagination[limit]=50',
  '/api/dashboard/customer/contact/bulk-actions/options',

  // Funnels
  '/api/dashboard/customer/funnels/list?pagination[limit]=10',
  '/api/dashboard/customer/funnels/count?pagination[limit]&filter[isActive]=true',
  // For specific funnel: /api/dashboard/customer/funnels/{id}
  // For funnel steps:    /api/dashboard/customer/funnels/{id}/steps/list
  // For funnel stats:    /api/dashboard/customer/funnels/{id}/stats

  // Email
  '/api/dashboard/customer/mailing/campaigns/list?pagination[limit]=10',
  '/api/dashboard/customer/mailing/campaigns/list-all',
  '/api/dashboard/customer/mailing/newsletters/list?pagination[limit]=10',

  // Payments
  '/api/dashboard/customer/payment/transactions/list?pagination[limit]=10',
  '/api/dashboard/customer/payment/subscriptions/list?pagination[limit]=10',
  '/api/dashboard/customer/payment/payment/notifications',

  // Automation
  '/api/dashboard/customer/automation/rules/list?pagination[limit]=10',
  '/api/dashboard/customer/workflows/list?pagination[limit]=10',

  // Other
  '/api/dashboard/customer/blogs/list?pagination[limit]=10',
  '/api/dashboard/customer/courses/list?pagination[limit]=10',
  '/api/dashboard/customer/products/list?pagination[limit]=10',

  // Notifications
  '/api/dashboard/notification-center/notifications',
  '/api/dashboard/notification-center/notifications/has-unread',
];

async function main() {
  const bridge = new BrowserBridge();
  const page = await bridge.connect({ workspace: 'sio-explore' });

  await page.goto(`${BASE}/dashboard`);
  await new Promise(r => setTimeout(r, 5000));

  console.log(`Probing ${ENDPOINTS_TO_PROBE.length} API endpoints...\n`);

  const working: string[] = [];

  for (const ep of ENDPOINTS_TO_PROBE) {
    const fullUrl = `${BASE}${ep}`;
    try {
      const result = await page.evaluate(`
        (async () => {
          try {
            const res = await fetch('${fullUrl}', { credentials: 'include' });
            if (!res.ok) return JSON.stringify({ status: res.status });
            const data = await res.json();
            const keys = !Array.isArray(data) && typeof data === 'object' ? Object.keys(data) : [];
            return JSON.stringify({ status: res.status, keys, isArray: Array.isArray(data), preview: JSON.stringify(data).substring(0, 500) });
          } catch(e) { return JSON.stringify({ error: e.message }); }
        })()
      `) as string;

      const r = JSON.parse(typeof result === 'string' ? result : JSON.stringify(result));
      if (r.status === 200) {
        working.push(ep);
        console.log(`✓ ${ep}`);
        console.log(`  Keys: [${r.keys?.join(', ')}] | Array: ${r.isArray}`);
        console.log(`  ${r.preview?.substring(0, 300)}\n`);
      }
    } catch {}
  }

  console.log(`\n=== ${working.length}/${ENDPOINTS_TO_PROBE.length} endpoints working ===`);

  const outDir = '.opencli/explore/systemeio';
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(`${outDir}/probe-results.json`, JSON.stringify(working, null, 2));
  console.log(`Saved to ${outDir}/probe-results.json`);

  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
