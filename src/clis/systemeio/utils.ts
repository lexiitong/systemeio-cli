/**
 * Shared utilities for systeme.io adapters.
 * All API calls go through the browser's fetch with credentials: 'include'
 * to reuse the logged-in session cookies.
 */
import type { IPage } from '../../types.js';
import { CommandExecutionError } from '../../errors.js';

const API_BASE = 'https://systeme.io/api/dashboard';

/**
 * Fetch a systeme.io API endpoint using the browser session.
 * Handles pagination params and error responses.
 */
export async function sioFetch(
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
      if (!res.ok) return { __sio_error: true, status: res.status, message: res.statusText };
      return res.json();
    })()
  `);

  if (result && typeof result === 'object' && (result as Record<string, unknown>).__sio_error) {
    const err = result as Record<string, unknown>;
    throw new CommandExecutionError(
      `systeme.io API error: ${err.status} ${err.message}`,
    );
  }

  return result;
}

/**
 * Fetch a paginated list endpoint. Returns the items array.
 * Supports cursor-based pagination via `pagination[startFrom]=<lastId>`
 * when the requested limit exceeds a single page (max 50 per page).
 */
export async function sioList(
  page: IPage,
  path: string,
  opts: { limit?: number; params?: Record<string, string | number | boolean> } = {},
): Promise<unknown[]> {
  const requestedLimit = opts.limit ?? 50;
  // systeme.io API requires 10 <= limit <= 50
  const pageSize = Math.min(Math.max(requestedLimit, 10), 50);

  const extraParams: string[] = [];
  if (opts.params) {
    for (const [k, v] of Object.entries(opts.params)) {
      if (v !== undefined && v !== null && v !== '') {
        extraParams.push(`${k}=${encodeURIComponent(String(v))}`);
      }
    }
  }

  // Single page: no cursor needed
  if (requestedLimit <= 50) {
    const paramParts = [`pagination[limit]=${pageSize}`, ...extraParams];
    const fullPath = `${path}?${paramParts.join('&')}`;
    const result = await sioFetchRaw(page, fullPath) as Record<string, unknown>;
    const items = result?.items;
    return Array.isArray(items) ? items : [];
  }

  // Multi-page: cursor-based pagination using pagination[startFrom]
  const allItems: unknown[] = [];
  let cursor: number | null = null;

  while (allItems.length < requestedLimit) {
    const paramParts = [`pagination[limit]=${pageSize}`, ...extraParams];
    if (cursor != null) {
      paramParts.push(`pagination[startFrom]=${cursor}`);
    }
    const fullPath = `${path}?${paramParts.join('&')}`;
    const result = await sioFetchRaw(page, fullPath) as Record<string, unknown>;
    const items = result?.items;
    if (!Array.isArray(items) || items.length === 0) break;

    allItems.push(...items);
    if (!result?.hasMore) break;

    const lastItem = items[items.length - 1] as Record<string, unknown>;
    cursor = lastItem?.id as number;
    if (cursor == null) break;
  }

  return allItems.slice(0, requestedLimit);
}

/**
 * Fetch a raw path (already includes query string). No URL encoding of brackets.
 */
export async function sioFetchRaw(page: IPage, path: string): Promise<unknown> {
  const fullUrl = `${API_BASE}${path}`;
  const result = await page.evaluate(`
    (async () => {
      const res = await fetch(${JSON.stringify(fullUrl)}, { credentials: 'include' });
      if (!res.ok) return { __sio_error: true, status: res.status, message: res.statusText };
      return res.json();
    })()
  `);

  if (result && typeof result === 'object' && (result as Record<string, unknown>).__sio_error) {
    const err = result as Record<string, unknown>;
    throw new CommandExecutionError(
      `systeme.io API error: ${err.status} ${err.message}`,
    );
  }

  return result;
}
