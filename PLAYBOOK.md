# OpenCLI Adapter Playbook

> How to turn any website into a CLI. This guide is written for AI agents (Claude, Cursor, Windsurf) but works for humans too.

## Overview

OpenCLI turns websites into command-line tools by reusing your browser's logged-in session. The flow:

```
CLI command → Daemon (port 19825) → Chrome Extension → Browser fetch() → Website API → Structured output
```

No API keys needed. No credentials stored. The browser does all the authentication.

## The 3-Phase Process

### Phase 1: API Discovery
Find what API endpoints the website uses internally.

### Phase 2: Build Adapters
Create CLI commands that call those endpoints and return structured data.

### Phase 3: AI Agent Integration
Add documentation and slash commands so AI agents can use your CLI naturally.

---

## Phase 1: API Discovery

### Goal
Map every useful API endpoint the website exposes internally. Most modern web apps (React, Next.js, Vue, Angular) have internal APIs that the frontend calls — these are what we'll use.

### Method A: Browser DevTools (Manual, Best Starting Point)

1. Open the website in Chrome, log in
2. Open DevTools → Network tab → filter by `Fetch/XHR`
3. Navigate through the dashboard pages you care about
4. Note every API call: URL, method, response shape

**What to look for:**
- REST endpoints: `/api/...`, `/v1/...`, `/dashboard/...`
- GraphQL endpoints: usually a single `/graphql` URL with varying queries
- Pagination patterns: `?page=1&limit=20`, `?offset=0`, `?cursor=...`
- Auth patterns: cookies, bearer tokens, custom headers
- Filter/sort params: `?filter[status]=active`, `?sort=created_at`

### Method B: Automated Probing (Best for Completeness)

Use the BrowserBridge to programmatically probe endpoints. Create a script in `scripts/`:

```typescript
import { BrowserBridge } from '../src/browser/mcp.js';

const BASE = 'https://example.com/api';

const ENDPOINTS_TO_PROBE = [
  '/users/me',
  '/dashboard/data',
  '/items/list?limit=10',
  // ... add candidates
];

async function main() {
  const bridge = new BrowserBridge();
  const page = await bridge.connect({ workspace: 'explore' });
  await page.goto('https://example.com/dashboard');
  await new Promise(r => setTimeout(r, 5000));

  for (const ep of ENDPOINTS_TO_PROBE) {
    const url = `${BASE}${ep}`;
    const result = await page.evaluate(`
      (async () => {
        try {
          const res = await fetch('${url}', { credentials: 'include' });
          if (!res.ok) return JSON.stringify({ status: res.status });
          const data = await res.json();
          const keys = typeof data === 'object' && !Array.isArray(data) ? Object.keys(data) : [];
          return JSON.stringify({ status: res.status, keys, isArray: Array.isArray(data),
            preview: JSON.stringify(data).substring(0, 500) });
        } catch(e) { return JSON.stringify({ error: e.message }); }
      })()
    `);
    const r = JSON.parse(result);
    if (r.status === 200) {
      console.log(`✓ ${ep}`);
      console.log(`  Keys: [${r.keys?.join(', ')}]`);
      console.log(`  ${r.preview?.substring(0, 300)}\n`);
    }
  }
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
```

### Method C: XHR Interception (For Client-Side API Calls)

Some pages make API calls after load (e.g., infinite scroll, tabs). Intercept them:

```typescript
// Inject interceptor BEFORE navigating
await page.evaluate(`
  window.__captured = [];
  const origFetch = window.fetch;
  window.fetch = function(...args) {
    const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
    const p = origFetch.apply(this, args);
    if (url.includes('/api/')) {
      p.then(async res => {
        const clone = res.clone();
        const body = await clone.text();
        window.__captured.push({ url, status: res.status, body: body.substring(0, 3000) });
      });
    }
    return p;
  };
`);

await page.goto('https://example.com/dashboard');
await new Promise(r => setTimeout(r, 10000));

const calls = JSON.parse(await page.evaluate('JSON.stringify(window.__captured)'));
```

**Important:** `page.goto()` resets JavaScript context, so inject the interceptor and navigate in one evaluate, or use it for post-load interactions only.

### Method D: SSR / Server-Rendered Pages (Next.js, Nuxt, etc.)

Some data is embedded in HTML, not fetched via API. Two approaches:

**1. Check `__NEXT_DATA__` (Next.js):**
```typescript
const data = await page.evaluate(`
  (() => {
    const el = document.getElementById('__NEXT_DATA__');
    return el ? JSON.parse(el.textContent)?.props?.pageProps : null;
  })()
`);
```

**2. DOM Scraping (last resort):**
```typescript
const text = await page.evaluate('document.body.innerText.substring(0, 5000)');
// Parse with regex or string matching
```

### Discovery Checklist

For each endpoint you find, document:
- [ ] Full URL path
- [ ] HTTP method (GET, POST, etc.)
- [ ] Required params (pagination, filters)
- [ ] Response shape (keys, nesting, array vs object)
- [ ] Pagination pattern (limit/offset, cursor, page number)
- [ ] Auth method (cookies, headers)
- [ ] Any quirks (e.g., minimum limit, URL encoding requirements)

---

## Phase 2: Build Adapters

### File Structure

```
src/clis/<sitename>/
├── utils.ts          # Shared fetch helpers (API base URL, error handling, pagination)
├── account.ts        # User/account commands
├── <domain1>.ts      # Commands grouped by feature area
├── <domain2>.ts      # More command groups
└── ...
```

### Step 1: Create the Utils File

This is the foundation. Every site adapter needs fetch helpers.

```typescript
// src/clis/mysite/utils.ts
import type { IPage } from '../../types.js';
import { CommandExecutionError } from '../../errors.js';

const API_BASE = 'https://example.com/api';

/**
 * Fetch a single API endpoint using the browser session.
 */
export async function apiFetch(
  page: IPage,
  path: string,
  opts: { params?: Record<string, string | number | boolean> } = {},
): Promise<unknown> {
  const url = new URL(`${API_BASE}${path}`);
  if (opts.params) {
    for (const [k, v] of Object.entries(opts.params)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const result = await page.evaluate(`
    (async () => {
      const res = await fetch(${JSON.stringify(url.toString())}, { credentials: 'include' });
      if (!res.ok) return { __error: true, status: res.status, message: res.statusText };
      return res.json();
    })()
  `);

  if (result && typeof result === 'object' && (result as any).__error) {
    throw new CommandExecutionError(`API error: ${(result as any).status} ${(result as any).message}`);
  }
  return result;
}

/**
 * Fetch a paginated list endpoint. Adapt the pagination pattern to your site.
 */
export async function apiList(
  page: IPage,
  path: string,
  opts: { limit?: number; params?: Record<string, string | number | boolean> } = {},
): Promise<unknown[]> {
  const limit = opts.limit ?? 50;
  const result = await apiFetch(page, path, {
    params: { ...opts.params, limit },
  }) as any;

  // Adapt this to your site's response shape:
  // - { items: [...] }           → return result.items
  // - { data: [...] }            → return result.data
  // - { results: [...] }         → return result.results
  // - Direct array               → return result
  const items = result?.items ?? result?.data ?? result?.results ?? result;
  return Array.isArray(items) ? items : [];
}
```

**If your site uses non-standard URL encoding** (e.g., literal `[]` in query params):

```typescript
export async function apiFetchRaw(page: IPage, path: string): Promise<unknown> {
  const fullUrl = `${API_BASE}${path}`;
  const result = await page.evaluate(`
    (async () => {
      const res = await fetch(${JSON.stringify(fullUrl)}, { credentials: 'include' });
      if (!res.ok) return { __error: true, status: res.status, message: res.statusText };
      return res.json();
    })()
  `);
  if (result && typeof result === 'object' && (result as any).__error) {
    throw new CommandExecutionError(`API error: ${(result as any).status} ${(result as any).message}`);
  }
  return result;
}
```

### Step 2: Create Command Files

Each command is registered with `cli({...})`. Group related commands in one file.

```typescript
// src/clis/mysite/items.ts
import { cli, Strategy } from '../../registry.js';
import { apiList, apiFetch } from './utils.js';

// List command with pagination
cli({
  site: 'mysite',
  name: 'items',
  description: 'List items',
  domain: 'example.com',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of items' },
    { name: 'status', help: 'Filter by status (active, archived)' },
  ],
  columns: ['id', 'name', 'status', 'createdAt'],
  func: async (page, args) => {
    await page.goto('https://example.com/dashboard');
    const params: Record<string, string | number | boolean> = {};
    if (args.status) params.status = String(args.status);
    const items = await apiList(page, '/items', {
      limit: Number(args.limit),
      params,
    });
    return (items as any[]).map((item: any) => ({
      id: item.id,
      name: item.name,
      status: item.status,
      createdAt: item.created_at?.split('T')[0] ?? '',
    }));
  },
});

// Detail command with positional ID
cli({
  site: 'mysite',
  name: 'item-detail',
  description: 'Get item details',
  domain: 'example.com',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'item-id', positional: true, required: true, help: 'Item ID' },
  ],
  columns: ['field', 'value'],
  func: async (page, args) => {
    await page.goto('https://example.com/dashboard');
    const item = await apiFetch(page, `/items/${args['item-id']}`) as any;
    return [
      { field: 'ID', value: item.id },
      { field: 'Name', value: item.name },
      { field: 'Status', value: item.status },
      // ... more fields
    ];
  },
});
```

### Step 3: Handle Edge Cases

**DOM Scraping (for SSR pages without API endpoints):**

```typescript
cli({
  site: 'mysite',
  name: 'stats',
  description: 'Get stats from rendered page',
  domain: 'example.com',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'id', positional: true, required: true },
  ],
  columns: ['metric', 'value'],
  func: async (page, args) => {
    await page.goto(`https://example.com/items/${args.id}/stats`);
    await new Promise(r => setTimeout(r, 6000)); // Wait for SSR render

    const raw = await page.evaluate(`
      (() => {
        const text = document.body.innerText;
        const stats = {};
        const viewsMatch = text.match(/Views\\n([\\d,]+)/);
        if (viewsMatch) stats.views = viewsMatch[1];
        // ... more patterns
        return JSON.stringify(stats);
      })()
    `);
    const stats = JSON.parse(raw);
    return [
      { metric: 'Views', value: stats.views ?? '-' },
      // ...
    ];
  },
});
```

**Key-value output (for single-entity responses):**
```typescript
columns: ['field', 'value'],
// Return: [{ field: 'Name', value: 'foo' }, { field: 'Status', value: 'active' }]
```

**Table output (for lists):**
```typescript
columns: ['id', 'name', 'status', 'createdAt'],
// Return: [{ id: 1, name: 'foo', status: 'active', createdAt: '2024-01-01' }, ...]
```

### Step 4: Build & Test

```bash
npm run build                              # Compile + build manifest
npx tsx src/main.ts mysite items           # Test in dev mode
npx tsx src/main.ts mysite items -f json   # JSON output
```

### Common Patterns Reference

| Pattern | When to use | Example |
|---------|-------------|---------|
| `apiFetch()` | Single entity, account info | `/users/me`, `/items/123` |
| `apiList()` | Paginated lists | `/items?limit=50` |
| `apiFetchRaw()` | URL needs literal special chars | `?filter[status]=active` |
| DOM scraping | SSR page, no API endpoint | Stats pages, dashboards |
| `page.evaluate()` | Need to run JS in browser context | All fetch calls, DOM reads |

### Strategy Selection Guide

| Strategy | When to use | `browser` |
|----------|-------------|-----------|
| `PUBLIC` | Public API, no auth needed | `false` |
| `COOKIE` | Most common — reuse login session | `true` |
| `HEADER` | API needs custom auth headers | `true` |
| `INTERCEPT` | Need to capture XHR/GraphQL traffic | `true` |
| `UI` | Write operations (click, type, submit) | `true` |

Most adapters use **COOKIE** strategy.

---

## Phase 3: AI Agent Integration

### 1. AGENT.md (Universal — works with any AI tool)

Create `AGENT.md` at the project root. This is auto-detected by Claude Code, Cursor, Windsurf, etc.

```markdown
# OpenCLI — <SiteName> Agent Instructions

You have access to the `opencli` CLI tool for <SiteName>.

## Quick Start
\`\`\`bash
opencli <site> <command> [args] [-f json|table]
\`\`\`

## Command Reference
| Command | Description | Key Args |
|---------|-------------|----------|
| `<site> me` | Account info | — |
| `<site> items` | List items | `--limit N` |
| ... | ... | ... |

## Tips
- Use `-f json` for structured output
- Users don't know IDs — look up by name first
- Each command takes ~5-7s (browser round-trip)
```

### 2. Claude Code Slash Command

Create `.claude/commands/<site>.md`:

```markdown
You are a <SiteName> assistant. The user will ask questions about their <SiteName> account.

## Instructions
1. Parse the user's question: $ARGUMENTS
2. Determine which opencli command(s) to run
3. Execute via bash: `npx tsx src/main.ts <site> <command>`
4. Present results conversationally

## Command Map
- Account info → `<site> me`
- List items → `<site> items --limit N`
- Item details → `<site> item-detail <id>`
...

## Rules
- When user mentions an item by NAME, first list items to find the ID
- Use `-f json` when cross-referencing data
- Be concise — lead with the answer
```

### 3. CLAUDE.md (Project Context)

Add a section documenting available commands, API patterns, and how to add new ones. This gives any AI agent working in the repo full context.

### 4. README.md

Write for humans who will clone the repo:
- Quick start (clone, install, connect browser, test)
- Full command reference with examples
- Output format examples (table, json)
- Browser connection methods (extension vs CDP)
- How to add new commands

---

## Gotchas & Lessons Learned

1. **URL encoding**: Some APIs require literal `[]` in query params. `URL.searchParams.set()` encodes them as `%5B`/`%5D`. Use raw URL building when needed.

2. **Pagination minimums**: Some APIs enforce a minimum page size (e.g., limit >= 10). Add `Math.max()` in your list helper.

3. **SSR vs Client-Side**: Next.js/Nuxt apps often embed data in HTML via `getServerSideProps`. If DevTools Network shows no XHR calls on a page, the data is probably SSR. Use DOM scraping or `__NEXT_DATA__`.

4. **XHR interceptor timing**: `page.goto()` resets JavaScript context. You can't inject a fetch interceptor before navigation and expect it to survive. For post-load XHR, inject after the page loads. For during-load XHR, use DOM scraping instead.

5. **Wait times**: After `page.goto()`, SSR pages need 4-6 seconds to fully render. Client-side apps may need more. Use `await new Promise(r => setTimeout(r, 6000))` generously.

6. **`credentials: 'include'`**: Always include this in `fetch()` calls to send session cookies. Without it, authenticated endpoints return 401.

7. **Type assertions**: API responses are `unknown`. Cast with `as any` for quick prototyping, but document the expected shape in comments.

8. **Multi-currency**: If the site handles money, extract the currency symbol from the API response rather than hardcoding.

9. **Nested data**: API responses often have deeply nested structures (e.g., `item.mailing.currentEmail.subject`). Use optional chaining (`?.`) and null coalescing (`??`) throughout.

10. **GitHub push with workflows**: If the upstream repo has `.github/workflows/`, your OAuth token may not have the `workflow` scope. Remove workflows from tracking before pushing: `git rm -r --cached .github/workflows/`.

---

## Quick Reference: IPage API

```typescript
// Navigation
await page.goto(url);
await page.goto(url, { waitUntil: 'load', settleMs: 2000 });

// Execute JavaScript in browser
const result = await page.evaluate('document.title');
const data = await page.evaluate(`
  (async () => {
    const res = await fetch('/api/data', { credentials: 'include' });
    return res.json();
  })()
`);

// DOM interaction
await page.click('#submit-btn');
await page.typeText('#search', 'query');
await page.pressKey('Enter');

// Waiting
await page.wait(3); // seconds
await page.wait({ text: 'Loading complete', timeout: 10 });

// Network
await page.installInterceptor('.*api.*');
const requests = await page.getInterceptedRequests();

// Cookies
const cookies = await page.getCookies({ domain: 'example.com' });
```
