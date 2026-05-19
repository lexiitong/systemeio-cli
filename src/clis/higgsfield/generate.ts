/**
 * Image generation commands for Higgsfield.ai.
 *
 * Uses UI strategy — the app is fully SSR with React Server Components,
 * no REST API endpoints. All interaction is through the DOM.
 *
 * DOM structure (discovered 2026-03-26):
 * - Prompt: div[role="textbox"][contenteditable="true"] inside form#image-form
 * - Switches: button[role="switch"] — first is Unlimited (data-state), second is Extra free gens
 * - Generate: button containing text "Generate"
 * - Count: button with text "1/4" pattern
 * - Reference images: draggable divs inside fieldset, with input[type="file"] for upload
 */
import { cli, Strategy } from '../../registry.js';
import { navigateToGenerator } from './utils.js';
import type { IPage } from '../../types.js';
import { CommandExecutionError } from '../../errors.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execSync } from 'node:child_process';

/**
 * Clear and type prompt into the contenteditable textbox.
 *
 * This is a Lexical editor (React rich text). execCommand and direct DOM
 * mutations are ignored by Lexical's internal state. The only reliable way:
 *
 * 1. DELETE: Select all → fire beforeinput(deleteContentBackward) →
 *    clear innerHTML → fire input(deleteContentBackward)
 * 2. INSERT: Fire ClipboardEvent('paste') with DataTransfer containing the text
 *
 * Lexical intercepts paste events and updates its own state accordingly.
 */
async function typePrompt(page: IPage, prompt: string): Promise<void> {
  // Step 1: Clear existing prompt
  const clearResult = await page.evaluate(`
    (() => {
      const el = document.querySelector('form#image-form div[role="textbox"][contenteditable="true"]') ||
                 document.querySelector('div[role="textbox"][contenteditable="true"]');
      if (!el) return null;

      el.focus();

      // Select all content
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);

      // Fire beforeinput to let Lexical know we're deleting
      el.dispatchEvent(new InputEvent('beforeinput', {
        bubbles: true, cancelable: true,
        inputType: 'deleteContentBackward',
      }));

      // Clear the DOM
      el.innerHTML = '';

      // Fire input to confirm the deletion
      el.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        inputType: 'deleteContentBackward',
      }));

      return 'cleared';
    })()
  `);

  if (!clearResult) {
    throw new CommandExecutionError('Could not find prompt input. Make sure you are on the image generation page.');
  }

  await new Promise(r => setTimeout(r, 200));

  // Step 2: Insert new prompt via paste event
  await page.evaluate(`
    (() => {
      const el = document.querySelector('form#image-form div[role="textbox"][contenteditable="true"]') ||
                 document.querySelector('div[role="textbox"][contenteditable="true"]');
      if (!el) return;

      el.focus();

      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', ${JSON.stringify(prompt)});
      el.dispatchEvent(new ClipboardEvent('paste', {
        bubbles: true, cancelable: true, clipboardData,
      }));
    })()
  `);
}

/**
 * Set the Unlimited toggle. It's the first button[role="switch"] in the form.
 * data-state="on" means enabled, data-state="off" means disabled.
 */
async function setUnlimited(page: IPage, enabled: boolean): Promise<string> {
  const result = await page.evaluate(`
    (() => {
      const switches = document.querySelectorAll('form#image-form button[role="switch"]');
      // First switch is Unlimited, second is Extra free gens
      const toggle = switches[0];
      if (!toggle) return JSON.stringify({ found: false });

      const isOn = toggle.getAttribute('data-state') === 'on' ||
                   toggle.getAttribute('aria-checked') === 'true';

      const needsToggle = (${enabled} && !isOn) || (!${enabled} && isOn);

      if (needsToggle) {
        toggle.click();
        return JSON.stringify({ found: true, toggled: true, wasOn: isOn });
      }
      return JSON.stringify({ found: true, toggled: false, wasOn: isOn });
    })()
  `) as string;

  const r = JSON.parse(result);
  if (!r.found) return 'not-found';
  return r.toggled ? 'toggled' : 'already-set';
}

/**
 * Set the "Extra free gens" toggle. It's the second button[role="switch"].
 */
async function setExtraFreeGens(page: IPage, enabled: boolean): Promise<string> {
  const result = await page.evaluate(`
    (() => {
      const switches = document.querySelectorAll('form#image-form button[role="switch"]');
      // Second switch is Extra free gens
      const toggle = switches[1];
      if (!toggle) return JSON.stringify({ found: false });

      const isOn = toggle.getAttribute('data-state') === 'on' ||
                   toggle.getAttribute('aria-checked') === 'true';

      const needsToggle = (${enabled} && !isOn) || (!${enabled} && isOn);

      if (needsToggle) {
        toggle.click();
        return JSON.stringify({ found: true, toggled: true, wasOn: isOn });
      }
      return JSON.stringify({ found: true, toggled: false, wasOn: isOn });
    })()
  `) as string;

  const r = JSON.parse(result);
  if (!r.found) return 'not-found';
  return r.toggled ? 'toggled' : 'already-set';
}

/**
 * Set the number of images using Increment/Decrement buttons.
 */
async function setImageCount(page: IPage, count: number): Promise<void> {
  await page.evaluate(`
    (() => {
      const form = document.querySelector('form#image-form');
      if (!form) return;

      const dec = form.querySelector('button[aria-label="Decrement"]');
      const inc = form.querySelector('button[aria-label="Increment"]');

      // Parse current count from the display (e.g. "1/4")
      const countBtn = Array.from(form.querySelectorAll('button')).find(b => /^\\d+\\/\\d+$/.test(b.textContent?.trim() || ''));
      const match = countBtn?.textContent?.trim()?.match(/(\\d+)\\/(\\d+)/);
      if (!match) return;

      const current = parseInt(match[1]);
      const max = parseInt(match[2]);
      const target = Math.min(${count}, max);

      if (target < current && dec) {
        for (let i = 0; i < current - target; i++) dec.click();
      } else if (target > current && inc) {
        for (let i = 0; i < target - current; i++) inc.click();
      }
    })()
  `);
}

/**
 * Select aspect ratio from the dropdown.
 * Opens the listbox, finds the matching option, clicks it.
 * Valid values: auto, 1:1, 3:4, 4:3, 2:3, 3:2, 9:16, 16:9, 5:4, 4:5, 21:9
 */
async function setAspectRatio(page: IPage, ratio: string): Promise<void> {
  await page.evaluate(`
    (() => {
      const form = document.querySelector('form#image-form');
      if (!form) return;

      // Find the aspect ratio button (shows current ratio like "16:9" or "Auto")
      const buttons = Array.from(form.querySelectorAll('button'));
      const arBtn = buttons.find(b => {
        const t = b.textContent?.trim() || '';
        return /^\\d+:\\d+$/.test(t) || t === 'Auto';
      });
      if (!arBtn) return;

      // If already the right value, skip
      if (arBtn.textContent?.trim() === ${JSON.stringify(ratio)}) return;

      // Open the dropdown
      arBtn.click();
    })()
  `);

  await new Promise(r => setTimeout(r, 500));

  // Click the matching option
  await page.evaluate(`
    (() => {
      const options = document.querySelectorAll('[role="option"]');
      const target = ${JSON.stringify(ratio.toLowerCase() === 'auto' ? 'Auto' : ratio)};
      for (const opt of options) {
        if (opt.textContent?.trim() === target) {
          opt.click();
          return;
        }
      }
    })()
  `);

  await new Promise(r => setTimeout(r, 300));
}

/**
 * Select image quality from the dropdown.
 * Valid values: 1K, 2K, 4K
 */
async function setQuality(page: IPage, quality: string): Promise<void> {
  await page.evaluate(`
    (() => {
      const form = document.querySelector('form#image-form');
      if (!form) return;

      // Find the quality button (shows "1K", "2K", or "4K")
      const buttons = Array.from(form.querySelectorAll('button'));
      const qBtn = buttons.find(b => /^[124]K$/.test(b.textContent?.trim() || ''));
      if (!qBtn) return;

      // If already the right value, skip
      if (qBtn.textContent?.trim() === ${JSON.stringify(quality)}) return;

      // Open the dropdown
      qBtn.click();
    })()
  `);

  await new Promise(r => setTimeout(r, 500));

  // Click the matching option (option text may include "Unlimited" suffix)
  await page.evaluate(`
    (() => {
      const options = document.querySelectorAll('[role="option"]');
      const target = ${JSON.stringify(quality)};
      for (const opt of options) {
        if (opt.textContent?.trim()?.startsWith(target)) {
          opt.click();
          return;
        }
      }
    })()
  `);

  await new Promise(r => setTimeout(r, 300));
}

/**
 * Dismiss any popup/modal that appears (promo dialogs, announcements, etc.).
 * Higgsfield shows modals like "Generate with Nano Banana Pro and get 2 Seedream
 * generations for free" with a "Continue generating" button.
 */
async function dismissModals(page: IPage): Promise<void> {
  await page.evaluate(`
    (() => {
      // Try "Continue generating" button first (most common promo modal)
      const allBtns = Array.from(document.querySelectorAll('button'));
      const continueBtn = allBtns.find(b => /continue generating/i.test(b.textContent || ''));
      if (continueBtn) { continueBtn.click(); return 'continue'; }

      // Try any close/X button on a modal/dialog overlay
      const closeBtn = document.querySelector('[role="dialog"] button[aria-label="Close"]') ||
                       document.querySelector('[role="dialog"] button:has(svg)') ||
                       document.querySelector('.modal button[aria-label="Close"]');
      if (closeBtn) { closeBtn.click(); return 'close'; }

      // Try clicking the X icon (often an SVG inside a button near top-right of modal)
      const dialogs = document.querySelectorAll('[role="dialog"], [class*="modal"], [class*="overlay"]');
      for (const dialog of dialogs) {
        const xBtn = dialog.querySelector('button');
        if (xBtn && xBtn.querySelector('svg')) { xBtn.click(); return 'x-svg'; }
      }

      return null;
    })()
  `);
  await new Promise(r => setTimeout(r, 500));
}

/**
 * Click the Generate button. It's a submit button with text "Generate N".
 */
async function clickGenerate(page: IPage): Promise<void> {
  const clicked = await page.evaluate(`
    (() => {
      // Try submit button first (most specific)
      const form = document.querySelector('form#image-form');
      if (form) {
        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn && !submitBtn.disabled) {
          submitBtn.click();
          return 'submit';
        }
      }

      // Fallback: find any button with "Generate" text
      const allBtns = Array.from(document.querySelectorAll('button'));
      const genBtn = allBtns.find(b => /generate/i.test(b.textContent || ''));
      if (genBtn && !genBtn.disabled) {
        genBtn.click();
        return 'text-match';
      }

      return null;
    })()
  `);

  if (!clicked) {
    throw new CommandExecutionError('Could not find or click Generate button. It may be disabled.');
  }
}

/**
 * Snapshot the current image URLs on the page (before generation).
 */
async function snapshotImageUrls(page: IPage): Promise<Set<string>> {
  const raw = await page.evaluate(`
    (() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      return JSON.stringify(imgs.map(i => i.src).filter(s =>
        s.includes('higgs.ai') || s.includes('higgsfield.ai') || s.includes('cloudfront.net')
      ));
    })()
  `) as string;
  return new Set(JSON.parse(raw));
}

/**
 * Wait for new images to appear that weren't in the snapshot.
 * Monitors the "Generating" text indicator rather than the loader
 * (loader stays visible even after generation completes).
 */
async function waitForNewImages(page: IPage, beforeUrls: Set<string>, expectedCount: number, timeoutMs: number): Promise<string[]> {
  const startTime = Date.now();
  const pollInterval = 5000;
  const beforeArr = JSON.stringify(Array.from(beforeUrls));

  while (Date.now() - startTime < timeoutMs) {
    await new Promise(r => setTimeout(r, pollInterval));

    const result = await page.evaluate(`
      (() => {
        const beforeSet = new Set(${beforeArr});
        const bodyText = document.body.innerText;
        const isGenerating = bodyText.includes('Generating') || bodyText.includes('Queued');

        const imgs = Array.from(document.querySelectorAll('img'));
        const newUrls = imgs
          .filter(img => {
            const src = img.src || '';
            return (src.includes('higgs.ai') || src.includes('higgsfield.ai') || src.includes('cloudfront.net')) &&
                   !src.includes('avatar') && !src.includes('logo') && !src.includes('loader') &&
                   !src.includes('animation-loader') &&
                   img.naturalWidth > 50 &&
                   !beforeSet.has(src);
          })
          .map(img => img.src);

        return JSON.stringify({ newUrls, isGenerating });
      })()
    `) as string;

    const r = JSON.parse(result);

    // Done when: not generating AND we have new images
    if (!r.isGenerating && r.newUrls.length >= expectedCount) {
      return r.newUrls.slice(0, expectedCount);
    }
  }

  throw new CommandExecutionError(`Image generation timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
}

// === CLI Commands ===

cli({
  site: 'higgsfield',
  name: 'generate',
  description: 'Generate images from a text prompt',
  domain: 'higgsfield.ai',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'prompt', positional: true, required: true, help: 'Text prompt for image generation' },
    { name: 'model', default: 'nano_banana_2', help: 'Model to use (default: nano_banana_2)' },
    { name: 'ratio', default: '16:9', help: 'Aspect ratio: auto, 1:1, 3:4, 4:3, 2:3, 3:2, 9:16, 16:9, 5:4, 4:5, 21:9' },
    { name: 'quality', default: '2K', help: 'Image quality: 1K, 2K, 4K' },
    { name: 'count', type: 'int', default: 1, help: 'Number of images to generate (1-4)' },
    { name: 'unlimited', type: 'boolean', default: true, help: 'Use unlimited/free credits (default: true)' },
    { name: 'extra-free', type: 'boolean', default: false, help: 'Enable Extra free gens (adds 2 Seedream generations in parallel)' },
    { name: 'wait', type: 'boolean', default: true, help: 'Wait for generation to complete and return image URLs' },
    { name: 'timeout', type: 'int', default: 120, help: 'Max seconds to wait for generation (default: 120)' },
  ],
  columns: ['index', 'url', 'status'],
  func: async (page, args) => {
    const prompt = String(args.prompt);
    const model = String(args.model);
    const ratio = String(args.ratio);
    const quality = String(args.quality);
    const count = Math.min(4, Math.max(1, Number(args.count)));
    const unlimited = args.unlimited !== false;
    const extraFree = args['extra-free'] === true;
    const shouldWait = args.wait !== false;
    const timeoutMs = Number(args.timeout) * 1000;

    // Navigate to the generator
    await navigateToGenerator(page, model);
    await dismissModals(page);

    // Set selectors
    await setAspectRatio(page, ratio);
    await setQuality(page, quality);
    await setImageCount(page, count);

    // Set toggles
    await setUnlimited(page, unlimited);
    await setExtraFreeGens(page, extraFree);

    // Snapshot existing images before generation
    const beforeUrls = await snapshotImageUrls(page);

    // Type the prompt
    await typePrompt(page, prompt);
    await new Promise(r => setTimeout(r, 500));

    // Click generate
    await clickGenerate(page);
    await new Promise(r => setTimeout(r, 1500));
    await dismissModals(page);

    if (!shouldWait) {
      return [{ index: '1', url: '(generation started)', status: 'pending' }];
    }

    // Wait for new images
    const newImages = await waitForNewImages(page, beforeUrls, count, timeoutMs);

    return newImages.map((url, i) => ({
      index: String(i + 1),
      url,
      status: 'complete',
    }));
  },
});

/**
 * Remove all existing reference images from the form.
 * Each reference image has a remove button (SVG X icon) inside
 * the draggable container: div.touch-none > div.relative.rounded-xl > button
 */
async function clearReferenceImages(page: IPage): Promise<number> {
  const result = await page.evaluate(`
    (() => {
      let removed = 0;
      // Reference images are draggable containers with class "touch-none"
      // inside the fieldset. Each has a button child to remove it.
      const fieldset = document.querySelector('form#image-form fieldset');
      if (!fieldset) return JSON.stringify({ removed: 0 });

      const draggables = fieldset.querySelectorAll('.touch-none');
      for (const d of draggables) {
        // Only target ones that have an img (actual references, not empty upload slots)
        const img = d.querySelector('img[alt="object image"]');
        if (!img) continue;

        // The remove button is inside the rounded container
        const container = d.querySelector('.relative.rounded-xl');
        if (!container) continue;

        const removeBtn = container.querySelector('button');
        if (removeBtn) {
          removeBtn.click();
          removed++;
        }
      }
      return JSON.stringify({ removed });
    })()
  `) as string;

  const r = JSON.parse(result);
  if (r.removed > 0) {
    await new Promise(res => setTimeout(res, 500));
  }
  return r.removed;
}

/**
 * Detect the MIME type from a file extension.
 */
function mimeFromExt(ext: string): string {
  const map: Record<string, string> = {
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.png': 'image/png', '.webp': 'image/webp',
    '.gif': 'image/gif', '.bmp': 'image/bmp',
    '.svg': 'image/svg+xml', '.tiff': 'image/tiff',
  };
  return map[ext.toLowerCase()] || 'image/jpeg';
}

/**
 * Add a reference image by injecting it into the file input via DataTransfer.
 * Supports both URLs (fetched in-browser) and local file paths (read from disk + base64).
 */
async function addReferenceImage(page: IPage, reference: string): Promise<void> {
  const isUrl = reference.startsWith('http://') || reference.startsWith('https://');

  let evalScript: string;

  if (isUrl) {
    // URL: fetch in-browser and inject
    evalScript = `
      (async () => {
        try {
          const resp = await fetch(${JSON.stringify(reference)});
          if (!resp.ok) return JSON.stringify({ error: 'fetch failed: ' + resp.status });

          const blob = await resp.blob();
          const contentType = blob.type || 'image/webp';
          const ext = contentType.includes('png') ? 'png' : contentType.includes('jpeg') ? 'jpg' : 'webp';
          const file = new File([blob], 'reference.' + ext, { type: contentType });

          const fileInput = document.querySelector('form#image-form input[type="file"]');
          if (!fileInput) return JSON.stringify({ error: 'no file input found' });

          const dt = new DataTransfer();
          dt.items.add(file);
          fileInput.files = dt.files;
          fileInput.dispatchEvent(new Event('change', { bubbles: true }));

          return JSON.stringify({ ok: true, size: blob.size, type: contentType });
        } catch(e) {
          return JSON.stringify({ error: e.message });
        }
      })()
    `;
  } else {
    // Local file: read from disk, base64-encode, inject
    let filePath = path.resolve(reference);
    if (!fs.existsSync(filePath)) {
      throw new CommandExecutionError(`Reference image not found: ${filePath}`);
    }

    const ext = path.extname(filePath).toLowerCase();

    // Convert HEIC to JPEG (macOS sips)
    if (ext === '.heic' || ext === '.heif') {
      const tmpPath = filePath.replace(/\.heic$/i, '.jpg').replace(/\.heif$/i, '.jpg');
      try {
        execSync(`sips -s format jpeg "${filePath}" --out "${tmpPath}"`, { stdio: 'ignore' });
        filePath = tmpPath;
      } catch {
        throw new CommandExecutionError('Failed to convert HEIC to JPEG. Install sips (macOS) or convert manually.');
      }
    }

    // Auto-resize if file is larger than 1MB (base64 would be ~1.3MB, too large for evaluate)
    const stats = fs.statSync(filePath);
    if (stats.size > 1_000_000) {
      const tmpPath = filePath.replace(/(\.\w+)$/, '_resized$1');
      try {
        execSync(`sips -Z 1024 "${filePath}" --out "${tmpPath}"`, { stdio: 'ignore' });
        filePath = tmpPath;
      } catch {
        // If sips fails, try anyway with the original
      }
    }

    const fileBuffer = fs.readFileSync(filePath);
    const base64 = fileBuffer.toString('base64');
    const finalExt = path.extname(filePath);
    const mime = mimeFromExt(finalExt);
    const fileName = path.basename(filePath);

    evalScript = `
      (async () => {
        try {
          const b64 = ${JSON.stringify(base64)};
          const mime = ${JSON.stringify(mime)};
          const fileName = ${JSON.stringify(fileName)};

          // Decode base64 to binary
          const binary = atob(b64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

          const blob = new Blob([bytes], { type: mime });
          const file = new File([blob], fileName, { type: mime });

          const fileInput = document.querySelector('form#image-form input[type="file"]');
          if (!fileInput) return JSON.stringify({ error: 'no file input found' });

          const dt = new DataTransfer();
          dt.items.add(file);
          fileInput.files = dt.files;
          fileInput.dispatchEvent(new Event('change', { bubbles: true }));

          return JSON.stringify({ ok: true, size: blob.size, type: mime, fileName });
        } catch(e) {
          return JSON.stringify({ error: e.message });
        }
      })()
    `;
  }

  const result = await page.evaluate(evalScript) as string;
  const r = JSON.parse(result);
  if (r.error) {
    throw new CommandExecutionError(`Failed to add reference image: ${r.error}`);
  }

  // Wait for the image to be processed and shown as a thumbnail
  await new Promise(res => setTimeout(res, 2000));
}

cli({
  site: 'higgsfield',
  name: 'generate-ref',
  description: 'Generate images using a reference image (URL or from history)',
  domain: 'higgsfield.ai',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'prompt', positional: true, required: true, help: 'Text prompt for image generation' },
    { name: 'reference', positional: true, required: true, help: 'Reference image: local file path (e.g. ./photo.jpg) or URL' },
    { name: 'model', default: 'nano_banana_2', help: 'Model to use' },
    { name: 'ratio', default: '16:9', help: 'Aspect ratio: auto, 1:1, 3:4, 4:3, 2:3, 3:2, 9:16, 16:9, 5:4, 4:5, 21:9' },
    { name: 'quality', default: '2K', help: 'Image quality: 1K, 2K, 4K' },
    { name: 'count', type: 'int', default: 1, help: 'Number of images to generate (1-4)' },
    { name: 'unlimited', type: 'boolean', default: true, help: 'Use unlimited/free credits' },
    { name: 'extra-free', type: 'boolean', default: false, help: 'Enable Extra free gens (adds 2 Seedream generations in parallel)' },
    { name: 'timeout', type: 'int', default: 180, help: 'Max seconds to wait' },
  ],
  columns: ['index', 'url', 'status'],
  func: async (page, args) => {
    const prompt = String(args.prompt);
    const reference = String(args.reference);
    const model = String(args.model);
    const ratio = String(args.ratio);
    const quality = String(args.quality);
    const count = Math.min(4, Math.max(1, Number(args.count)));
    const unlimited = args.unlimited !== false;
    const extraFree = args['extra-free'] === true;
    const timeoutMs = Number(args.timeout) * 1000;

    await navigateToGenerator(page, model);
    await dismissModals(page);

    // Clear any existing reference images first
    const cleared = await clearReferenceImages(page);

    // Add the new reference image
    await addReferenceImage(page, reference);

    // Set selectors
    await setAspectRatio(page, ratio);
    await setQuality(page, quality);

    // Set toggles
    await setUnlimited(page, unlimited);
    await setExtraFreeGens(page, extraFree);

    // Set image count
    await setImageCount(page, count);

    // Snapshot existing images
    const beforeUrls = await snapshotImageUrls(page);

    // Type the prompt
    await typePrompt(page, prompt);
    await new Promise(r => setTimeout(r, 500));

    // Click generate
    await clickGenerate(page);
    await new Promise(r => setTimeout(r, 1500));
    await dismissModals(page);

    // Wait for new images
    const newImages = await waitForNewImages(page, beforeUrls, count, timeoutMs);

    return newImages.map((url, i) => ({
      index: String(i + 1),
      url,
      status: 'complete',
    }));
  },
});
