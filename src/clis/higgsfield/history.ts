/**
 * History / gallery commands for Higgsfield.ai.
 *
 * Generated images have alt="image generation" and their src contains the user ID
 * in the cloudfront URL path. They are NOT inside the form.
 */
import { cli, Strategy } from '../../registry.js';
import { navigateToGenerator } from './utils.js';
import type { IPage } from '../../types.js';

/**
 * Scrape generated images from the main feed (not the form).
 * Filters by alt="image generation" to exclude UI assets.
 */
async function scrapeGeneratedImages(page: IPage): Promise<any[]> {
  const raw = await page.evaluate(`
    (() => {
      const form = document.querySelector('form#image-form');
      const imgs = Array.from(document.querySelectorAll('img'));

      const results = [];
      const seenBase = new Set();

      for (const img of imgs) {
        // Must be outside the form
        if (form && form.contains(img)) continue;

        // Must be a generated image
        if (img.alt !== 'image generation') continue;

        const src = img.src || '';
        if (!src.includes('cloudfront.net') && !src.includes('higgs.ai')) continue;

        // Deduplicate by the base cloudfront path (ignore width/quality params)
        const cfMatch = src.match(/cloudfront\\.net\\/([^&]+)/);
        const baseKey = cfMatch ? cfMatch[1] : src;
        if (seenBase.has(baseKey)) continue;
        seenBase.add(baseKey);

        // Only take the larger version (w=1920), skip thumbnails (w=120)
        if (src.includes('w=120')) continue;

        results.push({ url: src });
      }

      return JSON.stringify(results);
    })()
  `) as string;

  return JSON.parse(raw);
}

cli({
  site: 'higgsfield',
  name: 'history',
  description: 'List recent image generations from history',
  domain: 'higgsfield.ai',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 20, help: 'Number of images to return' },
  ],
  columns: ['index', 'url'],
  func: async (page, args) => {
    const limit = Number(args.limit);
    await navigateToGenerator(page);

    const items = await scrapeGeneratedImages(page);

    return items.slice(0, limit).map((item: any, i: number) => ({
      index: String(i + 1),
      url: item.url,
    }));
  },
});

cli({
  site: 'higgsfield',
  name: 'get-image',
  description: 'Get the URL of a generated image by its position in the feed',
  domain: 'higgsfield.ai',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'index', positional: true, default: '1', help: 'Image position (1 = most recent)' },
  ],
  columns: ['field', 'value'],
  func: async (page, args) => {
    const targetIndex = Number(args.index) || 1;
    await navigateToGenerator(page);

    const items = await scrapeGeneratedImages(page);

    if (items.length === 0) {
      return [{ field: 'Error', value: 'No generated images found on page.' }];
    }

    const item = items[targetIndex - 1];
    if (!item) {
      return [{ field: 'Error', value: `Image #${targetIndex} not found. ${items.length} images visible.` }];
    }

    return [
      { field: 'Index', value: String(targetIndex) },
      { field: 'URL', value: item.url },
    ];
  },
});
