---
name: playwright-bot-bypass
description: This skill should be used when the user asks to "bypass bot detection", "avoid CAPTCHA", "stealth browser automation", "undetected playwright", "bypass Google bot check", "rebrowser-playwright", "patchright", "moli", or needs to automate websites that detect and block bots.
version: 2.3.0
---

# Playwright Bot Bypass

Reduce bot detection using patchright + real headed Chrome, or connect to a Moli CDP server. Passes fingerprint checkers (bot.sannysoft.com, areyouheadless) and avoids triggering CAPTCHAs on Google. **Not** a guaranteed bypass for CDP/runtime-aware enterprise bot managers — see "Detection Coverage" for measured results.

> **Authorized use only.** This is for QA, accessibility testing, and research on sites you own or are permitted to test. Respect each site's Terms of Service, `robots.txt`, and applicable law. Do not use it to bypass paywalls, abuse rate limits, or scrape against a site's stated wishes.

## How Detection Is Defeated (and by which layer)

Evasion comes from **three** layers, not one — most of it is the real browser, not hand-written JS:

| Detection Point | Standard Playwright (headless) | Defeated by |
|-----------------|--------------------------------|-------------|
| CDP / `Runtime.enable` leak | Present (headless tell) | **patchright** (baked into the driver) |
| `window.__pwInitScripts` (`isPlaywright`) | Present | **artifact strip** (init script deletes it every nav) |
| `navigator.webdriver` | `true` | **patchright** (reports `false`; we do NOT delete it — `undefined` is itself a tell) |
| WebGL Renderer | SwiftShader (software) | **`channel:'chrome'` + headed mode** (real GPU) |
| User Agent | Contains "HeadlessChrome" | **`channel:'chrome'`** (real Chrome UA) — no JS override |
| Canvas fingerprint | Software-rendered tell | **headed real Chrome** (genuine GPU canvas) — no JS noise |
| `navigator.plugins` | Empty array | **headed real Chrome** (genuine PluginArray) — no JS fake |
| `navigator.languages` | `['en-US']` only | **`locale` option** (native, worker-consistent — no JS getter) |

> **Why so little hand-written JS?** Across v2.1/v2.2 the old fake-PluginArray, canvas-noise, hardcoded-`hardwareConcurrency`, permissions-override, `webdriver` delete, and `navigator.languages` getter were all removed — every one created a *detectable inconsistency* (own-property tells, worker mismatches, `undefined` webdriver, an `Illegal invocation` crash). v2.3 keeps exactly **two** active measures on the Chrome engine: strip Playwright's `__pwInitScripts` artifact, and rely on patchright's baked-in Runtime-fix. Everything else is the genuine, self-consistent real browser. Less faking = more consistent = harder to detect.

## Prerequisites

- **Node.js 18+** with ESM support (`.mjs` files)
- **Google Chrome** installed (not just Chromium)
- **Headed mode** required (`headless: false`) — no display = no stealth

Verify Chrome is installed:
```bash
# macOS
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --version
# Windows
"C:\Program Files\Google\Chrome\Application\chrome.exe" --version
# Linux
google-chrome --version
```

## Quick Start

### 1. Install

```bash
npm init -y && npm install patchright
```

### 2. Create `stealth-test.mjs`

```javascript
import os from 'node:os';
import path from 'node:path';

// patchright patches are baked in — no env setup needed.
const { chromium } = await import('patchright');

const browser = await chromium.launch({
  headless: false,                                  // headed = real GPU/canvas
  channel: 'chrome',                                // real Chrome = real UA/WebGL/plugins
  args: ['--disable-blink-features=AutomationControlled']
});

// `locale` sets navigator.languages + Accept-Language natively & consistently.
const context = await browser.newContext({ locale: 'ko-KR' });

// The ONLY init script: strip Playwright's main-world signature. Touch NOTHING
// on navigator — the real browser's values are already genuine & consistent.
await context.addInitScript(() => {
  for (const k of Object.getOwnPropertyNames(window)) {
    if (/^__pw|pwInitScripts|playwright/i.test(k)) {
      try { delete window[k]; } catch {}
    }
  }
  if (!window.chrome) window.chrome = {};
});

const page = await context.newPage();

try {
  await page.goto('https://bot.sannysoft.com', { waitUntil: 'networkidle' });
  const out = path.join(os.tmpdir(), 'stealth-test.png');
  await page.screenshot({ path: out });
  console.log(`Screenshot saved: ${out}`);
} finally {
  await browser.close();
}
```

### 3. Run

```bash
node stealth-test.mjs
```

## Using the Template (Recommended)

The `scripts/stealth-template.mjs` provides a reusable factory with all patches pre-applied:

```javascript
import { createStealthBrowser, humanDelay, humanType, simulateMouseMovement } from './scripts/stealth-template.mjs';

const { browser, page } = await createStealthBrowser();

try {
  await page.goto('https://example.com');

  // Human-like mouse movement (avoids Cloudflare Turnstile)
  await simulateMouseMovement(page);

  // Human-like typing instead of instant fill
  await humanType(page, 'input[name="q"]', 'search query');
  await humanDelay(300, 800);
} finally {
  await browser.close();
}
```

### Template Options

```javascript
const { browser, context, page } = await createStealthBrowser({
  headless: false,             // Required for stealth (default)
  viewport: { width: 1280, height: 800 },  // Default
  locale: 'ko-KR',            // Browser locale (default)
  userAgent: null,             // Custom UA (optional; default = real Chrome UA)
  storageState: './session.json',  // Cookie persistence (optional)
  proxy: { server: 'http://proxy:8080' },  // Proxy (optional)
  noSandbox: false             // Opt-in --no-sandbox (Linux root/CI only; it's a bot signal)
});

// Save session for reuse
import { saveSession } from './scripts/stealth-template.mjs';
await saveSession(context, './session.json');
```

## What the Template Actually Does

The template (v2.2) keeps the active surface to exactly **two** measures:

| Measure | Why |
|---------|-----|
| Strip `window.__pwInitScripts` / `__playwright*` (init script, every nav) | Removes the deterministic `isPlaywright` signature detectors key on |
| patchright's baked-in Runtime-fix (no env var, no init script) | Hides the CDP `Runtime.enable` headless leak |

It touches **nothing** on `navigator`. Everything else is delegated to the **real browser** (`channel:'chrome'` + headed): genuine User-Agent, WebGL/GPU renderer, canvas fingerprint, `PluginArray`, self-consistent permission/hardware values, and (via the `locale` option) native worker-consistent `navigator.languages` + Accept-Language.

**Removed across v2.1/v2.2** (each was net-negative — faked values inconsistently with the real environment): fake `navigator.plugins`, canvas `getImageData` noise, hardcoded `hardwareConcurrency`/`deviceMemory`, `outerWidth/Height` offset, the permissions override (crashed with `Illegal invocation`), the `navigator.webdriver` delete (made it `undefined` — a tell), and the `navigator.languages` getter (own-property + worker-mismatch tells).

Launch arg: `--disable-blink-features=AutomationControlled`. `--no-sandbox` is **opt-in** (`{ noSandbox: true }`) — it is both a security risk and an automation signal, so it is off by default.

> patchright may print non-fatal world-access warnings on heavy SPAs — the page still loads.

## Scripts

- **`scripts/stealth-template.mjs`** — Reusable stealth browser factory (all examples import this)
- **`scripts/bot-detection-test.mjs`** — Verify bypass at bot.sannysoft.com

## Examples

- **`examples/stealth-google-search.mjs`** — Google search without CAPTCHA
- **`examples/ab-test.mjs`** — Side-by-side detected vs stealth comparison
- **`examples/stealth-twitter-scrape.mjs`** — Twitter/X profile scraping

> **Note**: `ab-test.mjs` requires both `patchright` AND `playwright`:
> ```bash
> npm install patchright playwright && npx playwright install chromium
> ```

All screenshots are saved to the OS temp directory (`os.tmpdir()`) — `/tmp` on macOS/Linux, `%TEMP%` on Windows.

## Detection Coverage

Honest, tested results.

**Measured 2026-11-30** on both engines (macOS, Apple M2; patchright 1.64.3 + Chrome 158; Moli 1.1.17). sannysoft via `scripts/bot-detection-test.mjs`, the rest by visiting each detector in a stealth page and reading its verdict.

| Detector | `engine: 'chrome'` | `engine: 'moli'` |
|----------|--------------------|------------------|
| **bot.sannysoft.com** | ✅ all 6 colored rows pass; `navigator.webdriver false`; real Apple M2 WebGL | ✅ all 6 colored rows pass; `navigator.webdriver false`; WebGL vendor/renderer blank (non-Chromium) |
| **hmaker.github.io/selenium-detector** | ✅ "Passing" | ✅ "Passing" |
| **deviceandbrowserinfo.com/are_you_a_bot** | ✅ "You are human!" (`isBot:false`, `isPlaywright:false`, `isAutomatedWithCDP:false`) | ✅ "You are human!" (`isBot:false`) |
| **browserscan.net/bot-detection** | ✅ "Normal" | ✅ "Normal" |
| **creepjs** | ✅ 0% headless / 0% stealth (fuzzy "38% like headless" is not a detection) | ✅ 0% headless / 0% stealth |
| **bot-detector.rebrowser.net** | ⚠️ **2 red: `documentInterception`, `storagePartitioning`** — see note below | loaded; `runtimeEnableLeak` / `navigatorWebdriver` / `pwInitScripts` / `platformMismatch` rows green, but the page's JS did not settle enough to extract a reliable full red-count under Moli (not confirmed clean) |
| **iphey.com** | ✅ "Trustworthy" | ⚠️ test still computing at capture time (inconclusive this run) |
| **arh.antoinevastel.com/bots/areyouheadless** | ⚠️ site returned **HTTP 502** today (could not verify) | ⚠️ HTTP 502 (could not verify) |
| **nowsecure.nl** (Cloudflare Turnstile) | ⚠️ interactive Turnstile challenge shown — behavioral/IP gate, not a fingerprint check; not auto-passed | ⚠️ interactive Turnstile challenge shown |

> **Regression introduced by the patchright swap:** on the Chrome engine, `bot-detector.rebrowser.net` now flags `documentInterception` ("This page arrived with no network protocol although data was transferred … Patchright does this on every `exposeFunction`") and `storagePartitioning`. The earlier rebrowser-playwright build was reported as 0 red. These two reds are real today; the "0 red" claim no longer holds for the Chrome engine. The Moli path does not use `exposeFunction`/route interception (the artifact-strip init script is omitted there), so it is unlikely to trip `documentInterception`, but this run could not extract Moli's full red-count to confirm.

The Chrome↔Moli difference beyond the above: Moli reports a Windows/Chrome 145 UA and no WebGL vendor/renderer (it is a separate Rust engine, not Chromium), so its fingerprint population differs from real Chrome's.

### How v2.2 achieves this (and the one thing it can't fix)

Two levers:
1. **Artifact strip** — an init script in `createStealthBrowser()` deletes `window.__pwInitScripts` / `__playwright*` (the deterministic `isPlaywright` signature) on every navigation.
2. **patchright's baked-in Runtime-fix** — hides the CDP `Runtime.enable` leak at the driver level, no env var needed.

**The residual leak:** `window.__playwright_builtins__` is a separate, **non-configurable** Playwright global that cannot be deleted or redefined. None of the detectors above key on it today, but a future detector could. patchright (1.64.3) does not remove it either — tracked upstream in [rebrowser-patches#110](https://github.com/rebrowser/rebrowser-patches/issues/110), open with no fix.

> **Takeaway:** passes the fingerprint suites (sannysoft, deviceandbrowserinfo, browserscan, creepjs) on both engines, but **not every automation-framework probe** — patchright trips `documentInterception` and `storagePartitioning` on rebrowser.net (Chrome engine). Still **not** a guaranteed bypass for behavioral/IP systems (Cloudflare Turnstile, DataDome, Kasada) or login walls. For those, add residential IPs + real interaction, or switch engines — **patchright** (drop-in) or **nodriver** (structurally avoids the whole CDP/automation-protocol class).

### Real community sites (single logged-out load, residential IP, measured 2026-11-30, both engines)

One load each per engine on the same residential IP. 🟢 content loaded, 🟡 content behind the standard logged-out login modal (not a bot block), 🔴 bot/CAPTCHA wall.

| Site | `engine: 'chrome'` | `engine: 'moli'` |
|------|--------------------|------------------|
| Google search | 🟢 results, no CAPTCHA | 🔴 "unusual traffic" reCAPTCHA |
| X / Twitter (profile) | 🟢 profile + tweets loaded | 🟢 profile + tweets loaded |
| Reddit | 🔴 "Prove your humanity" reCAPTCHA | 🟢 subreddit content loaded |
| YouTube | 🟢 loaded | 🟢 loaded |
| TikTok (profile) | 🟢 loaded | 🟢 loaded |
| Instagram | 🟡 login modal over content | 🟡 login modal over content |
| Facebook | 🟡 login modal over content | 🟡 login modal over content |
| LinkedIn | 🟡 login/join over content | 🟡 login/join over content |

**Key result:** the two engines did not agree, and the disagreement was on the two CAPTCHA-prone sites. This run, Chrome passed Google but hit a Reddit humanity challenge, while Moli passed Reddit but hit Google's "unusual traffic" block. These are **IP / behavioral / session** gates, not fingerprint checks, and they vary run to run on the same IP. The examples `stealth-google-search.mjs` (Chrome) also reported "no CAPTCHA" and `stealth-twitter-scrape.mjs` (Chrome) loaded @elonmusk with tweets. **Caveat:** one load each; at volume IG/FB/LinkedIn enforce `datr`-cookie aging, HTTP 999 and rate limits, which this skill does not address.

## Limitations

- Requires `headless: false` (headed mode with display)
- Needs real Google Chrome installed (`channel: 'chrome'`)
- Some sites may still detect based on behavior patterns — use `humanDelay`, `humanType`, `simulateMouseMovement`
- Does not bypass CAPTCHAs, only prevents triggering them
- TLS/JA3 fingerprint is handled by `channel: 'chrome'` (uses real Chrome binary)
- `__playwright_builtins__` leak (see Detection Coverage) is unfixable at the skill level — it's inherent to patchright 1.64.3

## Python Support

### undetected-chromedriver (Recommended)

```bash
pip install undetected-chromedriver
```

```python
import undetected_chromedriver as uc

# Match your Chrome version: check chrome://version
driver = uc.Chrome()  # auto-detects version

driver.get("https://www.google.com")
search_box = driver.find_element("name", "q")
search_box.send_keys("your search query")
search_box.submit()
```

> Python `playwright-stealth` only patches at JS level — WebGL still shows SwiftShader. Use `undetected-chromedriver` instead.

### Alternative: Call Node.js from Python

```python
import subprocess
result = subprocess.run(['node', 'stealth-script.mjs', query], capture_output=True)
```

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `ERR_MODULE_NOT_FOUND` | Run `npm install patchright` in the same directory as your script |
| Browser not opening | Verify Chrome is installed (see Prerequisites) |
| WebGL shows SwiftShader | You're effectively headless / GPU-less. Run **headed** (`headless: false`) with `channel: 'chrome'` on a machine with a real GPU; SwiftShader is the software fallback, not an import issue |
| Still getting detected | Add `simulateMouseMovement()` and `humanDelay()` between actions |
| Process hangs | Ensure `browser.close()` is in a `finally` block |
| `SyntaxError: await` | File must be `.mjs` or have `"type": "module"` in package.json |
