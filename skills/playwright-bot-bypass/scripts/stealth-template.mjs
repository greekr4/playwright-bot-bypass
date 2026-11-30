#!/usr/bin/env node
/**
 * Stealth Browser Template v2.3
 * Reusable factory for bot-detection-resistant browser automation.
 *
 * Two engines, one API:
 *   - engine: 'chrome' (default) — real headed Chrome + patchright. patchright
 *     is the actively maintained Playwright fork (rebrowser-patches is stale
 *     since 2024 and benchmarks identically to vanilla), and it hides the CDP
 *     `Runtime.enable` leak at the driver level. On top of that real
 *     environment the template only strips Playwright's main-world artifacts
 *     (`window.__pwInitScripts` etc.), the signature detectors key on for
 *     `isPlaywright`. Nothing on `navigator` is faked — hand-rolled fakes were
 *     removed in v2.1/v2.2 because each created a detectable inconsistency.
 *   - engine: 'moli' — connect over CDP to a running Moli server
 *     (`moli serve`, https://github.com/lexmount/moli). Moli is its own engine,
 *     not Chromium, so the CDP-detection vector and Chrome fingerprints do not
 *     exist at all; it also runs headless, which Chrome-mode cannot. Site
 *     compatibility is lower, and the fingerprint population is different.
 *
 * RE-VERIFIED 2026-11-30 (macOS Apple M2, patchright 1.64.3 + Chrome 158, and
 * Moli 1.1.17): both engines pass every colored bot.sannysoft.com row
 * (webdriver false, real/consistent UA + plugins). rebrowser.net,
 * deviceandbrowserinfo and browserscan were last measured 2026-06-10 on the
 * earlier rebrowser-playwright build and were NOT re-run for the patchright
 * swap — see SKILL.md "Detection Coverage". Does NOT defeat IP-reputation /
 * behavioral / login walls, and `window.__playwright_builtins__` (a separate,
 * non-configurable Playwright global) cannot be stripped.
 *
 * Usage:
 *   import { createStealthBrowser, humanDelay, humanType, simulateMouseMovement } from './stealth-template.mjs';
 *   const { browser, context, page } = await createStealthBrowser();
 *
 * Authorized-use only: respect each site's Terms of Service, robots.txt, and
 * applicable law. Intended for QA, accessibility testing, and research.
 */

import { pathToFileURL } from 'node:url';

const { chromium } = await import('patchright');

// Init script (runs at document_start in the page) that removes Playwright's
// main-world signature objects. Defined as a string-free function so Playwright
// serializes it for injection. Verified to flip isPlaywright true->false.
function stripPlaywrightArtifacts() {
  const hide = (k) => {
    try { delete window[k]; } catch { /* non-configurable */ }
    if (Object.prototype.hasOwnProperty.call(window, k)) {
      try { Object.defineProperty(window, k, { get: () => undefined, configurable: true }); } catch { /* sealed */ }
    }
  };
  for (const k of Object.getOwnPropertyNames(window)) {
    if (/^__pw|pwInitScripts|playwright/i.test(k)) hide(k);
  }
  // window.chrome presence for the rare headless fallback (no-op in real Chrome).
  if (!window.chrome) window.chrome = {};
}

/**
 * Create a stealth browser instance.
 * @param {Object} options
 * @param {'chrome'|'moli'} options.engine - Engine: real Chrome via patchright (default) or a Moli CDP server
 * @param {string} options.cdpEndpoint - Moli's CDP endpoint (default http://127.0.0.1:9222, engine: 'moli' only)
 * @param {boolean} options.headless - Run headed (default: false, required for stealth; ignored for Moli)
 * @param {Object} options.viewport - Viewport size (default: { width: 1280, height: 800 })
 * @param {string} options.userAgent - Custom user agent (optional; defaults to real Chrome UA)
 * @param {string} options.locale - Browser locale (default: null = keep real Chrome languages). Emulating a locale overrides navigator.languages + Accept-Language on the MAIN thread only; workers keep Chrome's real list, so it reintroduces a main/worker mismatch that some detectors (deviceandbrowserinfo) flag. Leave null for best stealth; set it only when a site needs a specific language.
 * @param {string} options.storageState - Path to saved session state for cookie persistence (optional)
 * @param {Object} options.proxy - Proxy config { server, username?, password? } (optional)
 * @param {boolean} options.noSandbox - Add --no-sandbox (opt-in: needed for Linux root/CI, but is itself a bot signal — off by default)
 * @returns {Promise<{browser, context, page}>}
 */
export async function createStealthBrowser(options = {}) {
  const {
    engine = 'chrome',
    cdpEndpoint = 'http://127.0.0.1:9222',
    headless = false,
    viewport = { width: 1280, height: 800 },
    userAgent = null,
    locale = null,
    storageState = null,
    proxy = null,
    noSandbox = false
  } = options;

  // Moli: attach to a running CDP server instead of launching a browser. The
  // server owns headless-ness, profiles and proxies — launch options do not
  // apply. Moli is not a Playwright-launched Chromium, so the __pw artifacts do
  // not exist; adding the strip init script here makes every later page.goto
  // hang on this CDP connection, so it is deliberately omitted.
  if (engine === 'moli') {
    const browser = await chromium.connectOverCDP(cdpEndpoint);
    const context = browser.contexts()[0];
    const page = context.pages()[0] ?? await context.newPage();
    return { browser, context, page };
  }

  const launchOptions = {
    headless,
    channel: 'chrome',
    args: ['--disable-blink-features=AutomationControlled']
  };
  // --no-sandbox is a security risk AND an automation signal; opt in only when
  // the environment requires it (e.g. running as root in Linux CI).
  if (noSandbox) launchOptions.args.push('--no-sandbox');
  if (proxy) launchOptions.proxy = proxy;

  const browser = await chromium.launch(launchOptions);

  // Locale is left unset by default. An emulated `locale` overrides
  // navigator.languages + Accept-Language on the MAIN thread only; workers keep
  // real Chrome's language list, producing a main/worker mismatch that
  // deviceandbrowserinfo flags as `hasInconsistentWorkerValues`. Keeping the
  // real environment untouched makes both threads report the same list. Opt in
  // only when a site needs a specific language and worker checks don't matter.
  const contextOptions = { viewport };
  if (locale) contextOptions.locale = locale;
  if (userAgent) contextOptions.userAgent = userAgent;
  if (storageState) contextOptions.storageState = storageState;

  const context = await browser.newContext(contextOptions);

  // Strip Playwright's main-world artifacts on every navigation. This is the
  // ONLY init script — it touches nothing on navigator.
  await context.addInitScript(stripPlaywrightArtifacts);

  const page = await context.newPage();

  return { browser, context, page };
}

/**
 * Save session state for cookie persistence.
 * @param {BrowserContext} context
 * @param {string} path - File path to save state
 */
export async function saveSession(context, path) {
  await context.storageState({ path });
}

/**
 * Add a human-like random delay between actions.
 * @param {number} min - Minimum delay in ms
 * @param {number} max - Maximum delay in ms
 */
export function humanDelay(min = 100, max = 500) {
  return new Promise(resolve => {
    const delay = Math.random() * (max - min) + min;
    setTimeout(resolve, delay);
  });
}

/**
 * Type text with human-like speed.
 * @param {Page} page - Playwright page
 * @param {string} selector - Element selector
 * @param {string} text - Text to type
 */
export async function humanType(page, selector, text) {
  await page.click(selector);
  for (const char of text) {
    await page.keyboard.type(char);
    await humanDelay(50, 150);
  }
}

/**
 * Simulate natural mouse movement on the page.
 * Helps avoid Cloudflare Turnstile behavioral detection.
 * @param {Page} page
 * @param {number} moves - Number of movements (default: random 5-10)
 */
export async function simulateMouseMovement(page, moves) {
  const count = moves ?? 5 + Math.floor(Math.random() * 5);
  for (let i = 0; i < count; i++) {
    await page.mouse.move(
      100 + Math.random() * 600,
      100 + Math.random() * 400,
      { steps: 10 }
    );
    await humanDelay(50, 200);
  }
}

// CLI: run this file directly to open a stealth browser at bot.sannysoft.com.
// pathToFileURL handles spaces / non-ASCII / Windows paths correctly.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Testing stealth browser...');
  const { browser, page } = await createStealthBrowser();

  process.on('SIGINT', async () => {
    await browser.close();
    process.exit(0);
  });

  await page.goto('https://bot.sannysoft.com');
  console.log('Browser opened. Check results in the browser window.');
  console.log('Press Ctrl+C to close.');
}
