/**
 * Shared utilities for Higgsfield.ai adapters.
 *
 * Higgsfield uses Clerk for auth and a Next.js API layer.
 * API endpoints will be discovered via the discovery script.
 * For now, we set up the browser bridge and common helpers.
 */
import type { IPage } from '../../types.js';
import { CommandExecutionError } from '../../errors.js';

const BASE = 'https://higgsfield.ai';

// API base — will be refined after discovery. Common patterns:
// - /api/* (Next.js API routes)
// - /trpc/* (tRPC)
const API_BASE = `${BASE}/api`;

/**
 * Navigate to the image generation page and wait for it to load.
 */
export async function navigateToGenerator(page: IPage, model = 'nano_banana_2'): Promise<void> {
  await page.goto(`${BASE}/image/${model}`);
  await new Promise(r => setTimeout(r, 4000));
}

/**
 * Fetch a single API endpoint using the browser session.
 */
export async function hfFetch(
  page: IPage,
  path: string,
  opts: {
    params?: Record<string, string | number | boolean>;
    method?: string;
    body?: any;
  } = {},
): Promise<unknown> {
  const url = new URL(`${API_BASE}${path}`);
  if (opts.params) {
    for (const [k, v] of Object.entries(opts.params)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const fetchOpts: any = {
    credentials: 'include',
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
  };
  if (opts.body) {
    fetchOpts.body = JSON.stringify(opts.body);
  }

  const result = await page.evaluate(`
    (async () => {
      const res = await fetch(${JSON.stringify(url.toString())}, ${JSON.stringify(fetchOpts)});
      if (!res.ok) return { __api_error: true, status: res.status, message: res.statusText };
      const text = await res.text();
      try { return JSON.parse(text); } catch { return { __raw: text }; }
    })()
  `);

  if (result && typeof result === 'object' && (result as any).__api_error) {
    const err = result as any;
    throw new CommandExecutionError(`Higgsfield API error: ${err.status} ${err.message}`);
  }
  return result;
}

/**
 * Fetch a paginated list endpoint.
 */
export async function hfList(
  page: IPage,
  path: string,
  opts: { limit?: number; params?: Record<string, string | number | boolean> } = {},
): Promise<unknown[]> {
  const limit = opts.limit ?? 50;
  const result = await hfFetch(page, path, {
    params: { ...opts.params, limit },
  }) as any;

  const items = result?.items ?? result?.data ?? result?.results ?? result?.generations ?? result;
  return Array.isArray(items) ? items : [];
}

/**
 * Post to an API endpoint (for generation requests).
 */
export async function hfPost(
  page: IPage,
  path: string,
  body: any,
): Promise<unknown> {
  return hfFetch(page, path, { method: 'POST', body });
}

/**
 * Get the current user's Clerk session data from the browser.
 */
export async function getClerkUser(page: IPage): Promise<any> {
  const raw = await page.evaluate(`
    (async () => {
      try {
        const clerk = window.Clerk || window.__clerk;
        if (!clerk) return JSON.stringify({ error: 'Clerk not found — are you logged in?' });
        const user = clerk.user;
        if (!user) return JSON.stringify({ error: 'No user — please log in at higgsfield.ai' });
        return JSON.stringify({
          id: user.id,
          email: user.primaryEmailAddress?.emailAddress,
          firstName: user.firstName,
          lastName: user.lastName,
          imageUrl: user.imageUrl,
          username: user.username,
          createdAt: user.createdAt,
        });
      } catch(e) { return JSON.stringify({ error: e.message }); }
    })()
  `) as string;

  const data = JSON.parse(raw);
  if (data.error) {
    throw new CommandExecutionError(`Higgsfield: ${data.error}`);
  }
  return data;
}
