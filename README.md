# playwright-bot-bypass

[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757)](https://github.com/greekr4/playwright-bot-bypass)
[![Codex · Cursor](https://img.shields.io/badge/Codex%20·%20Cursor-skill-000000)](https://skills.sh)
[![version](https://img.shields.io/badge/version-2.3.0-blue)](https://github.com/greekr4/playwright-bot-bypass/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-green)](LICENSE)
[![detectors](https://img.shields.io/badge/fingerprint%20detectors-chrome%206%20%2F%20moli%205%20pass-brightgreen)](skills/playwright-bot-bypass/SKILL.md)

**Browser automation that passed 6 fingerprint detectors on real Chrome and 5 on the Moli engine** (measured 2026-11-30: sannysoft, deviceandbrowserinfo, browserscan, CreepJS and selenium-detector on both engines, plus iphey on Chrome). It uses a *real* headed Chrome instead of fragile JS fakes. Glue + tuning over [`patchright`](https://github.com/Kaliiiiiiiiii-Vinyzu/patchright) (the actively maintained Playwright fork — rebrowser-patches went stale in 2024) and [`undetected-chromedriver`](https://github.com/ultrafunkamsterdam/undetected-chromedriver), shipped as a one-import `createStealthBrowser()` and an agent skill. v2.3 adds a second engine: connect to a [Moli](https://github.com/lexmount/moli) CDP server for headless runs and a non-Chromium fingerprint.

It is **not** fully undetected: on patchright, `bot-detector.rebrowser.net` shows 2 red on the Chrome engine (`documentInterception`, `storagePartitioning`), and behavioral/CAPTCHA gates (Cloudflare Turnstile on nowsecure.nl, Google/Reddit reCAPTCHA) are not bypassed. `arh.../areyouheadless` returned HTTP 502 and iphey on Moli did not finish, so neither was verified today.

<p align="center">
  <img src="img/demo.gif" alt="Same command, same site, side by side: plain Playwright gets 'You are a bot!', while playwright-bot-bypass loads the real page." width="760" />
</p>

> ⚠️ **Authorized use only** — QA, accessibility, and research on sites you own or may test. Respect each site's ToS, `robots.txt`, and the law.

## Install

**Claude Code**

```
/plugin marketplace add greekr4/playwright-bot-bypass
/plugin install playwright-bot-bypass@playwright-bot-bypass
```

**Codex · Cursor · any agent** — one command via [skills.sh](https://skills.sh):

```bash
npx skills add greekr4/playwright-bot-bypass          # all detected agents
npx skills add greekr4/playwright-bot-bypass -a codex # Codex only
```

Then just describe the task, or invoke it explicitly with `$playwright-bot-bypass …`.

## Quick start

```bash
npm install patchright
```

```javascript
import { createStealthBrowser, humanType, simulateMouseMovement } from './scripts/stealth-template.mjs';

const { browser, page } = await createStealthBrowser();
try {
  await page.goto('https://example.com');
  await simulateMouseMovement(page);
  await humanType(page, 'input', 'query');
} finally {
  await browser.close(); // always in finally, or the process hangs
}
```

Prefer Python? `pip install undetected-chromedriver` → `uc.Chrome()`. (Skip `playwright-stealth` — it only patches JS, so WebGL still leaks SwiftShader.)

## Engines

| | `engine: 'chrome'` (default) | `engine: 'moli'` |
|---|---|---|
| Engine | Real headed Chrome + [patchright](https://github.com/Kaliiiiiiiiii-Vinyzu/patchright) | [Moli](https://github.com/lexmount/moli) (independent Rust engine, CDP server) |
| Detection story | Hides the CDP `Runtime.enable` leak; genuine Chrome fingerprints | Not Chromium at all — no CDP/Runtime tells, different fingerprint population |
| Headless | No (headless Chrome is detected) | Yes, native |
| Site compatibility | Best (real Chrome) | Lower on complex JS |
| Needs | Chrome installed, a display | `moli serve` running (no display needed) |

```javascript
// Moli mode: point at a running server, same factory.
import { createStealthBrowser } from './scripts/stealth-template.mjs';
const { page } = await createStealthBrowser({ engine: 'moli', cdpEndpoint: 'http://127.0.0.1:9222' });
```

Measured 2026-11-30, the engines do not behave identically on CAPTCHA-prone sites. Moli reports a Windows/Chrome UA and no WebGL vendor/renderer. On the same residential IP, Chrome passed Google search but hit a Reddit humanity challenge, while Moli passed Reddit but hit Google's "unusual traffic" block. Those are IP/behavioral gates and vary run to run. Full site-by-engine table is in [`SKILL.md`](skills/playwright-bot-bypass/SKILL.md).

## What it beats — and what it doesn't

| ✅ Beats | 🚫 Doesn't touch |
|---|---|
| Fingerprint suites (**measured 2026-11-30, both engines**): sannysoft, deviceandbrowserinfo, browserscan, creepjs, selenium-detector all pass | IP reputation & rate limits |
| Real UA, WebGL/GPU, canvas, PluginArray — genuine, **not** JS-spoofed | Behavioral / CAPTCHA gates (Turnstile, DataDome, Kasada) |
| Public YouTube / TikTok / X profiles load; login-wall sites (IG/FB/LinkedIn) serve content behind the normal logged-out modal | **rebrowser.net automation probes**: patchright trips `documentInterception` + `storagePartitioning` on the Chrome engine (2 red, 2026-11-30) |

One residual leak, `__playwright_builtins__`, can't be stripped by any current patch fork. Full measured matrix → [`SKILL.md`](skills/playwright-bot-bypass/SKILL.md).

## A/B: plain Playwright vs this skill

Panels below were captured **2026-06-10** (macOS, Apple Silicon). **A** = default `playwright` (headless bundled Chromium, no stealth). **B** = this skill via `createStealthBrowser()` (headed real Chrome + patchright + Playwright-artifact strip). Re-checked **2026-11-30** on patchright 1.64.3 + Chrome 158 (macOS, Apple M2):

- **bot.sannysoft.com**: panel reproduced. A shows `WebDriver present (failed)`, B shows `WebDriver missing (passed)`. Moli engine passes the same row set headless.
- **deviceandbrowserinfo.com**: B still "You are human!" on both engines.
- **bot-detector.rebrowser.net**: the "all green" B panel below **no longer holds** on patchright. The Chrome engine now trips 2 red rows (`documentInterception`, `storagePartitioning`). See [`SKILL.md`](skills/playwright-bot-bypass/SKILL.md) Detection Coverage.

**deviceandbrowserinfo.com — "Are you a bot?"**

| A · plain Playwright | B · this skill |
|:---:|:---:|
| ![A: detected as a bot](img/ab-dabi-before.png) | ![B: detected as human](img/ab-dabi-after.png) |
| ❌ **"You are a bot!"** (`isBot: true`) | ✅ **"You are human!"** (`isBot: false`) |

**bot-detector.rebrowser.net — CDP / automation tests**

| A · plain Playwright | B · this skill |
|:---:|:---:|
| ![A: red flags](img/ab-rebrowser-before.png) | ![B: 2026-06-10 capture](img/ab-rebrowser-after.png) |
| 🔴 `navigatorWebdriver = true` | `webdriver false`, no `__pwInitScripts`, no Runtime leak — but on patchright (2026-11-30) `documentInterception` + `storagePartitioning` now show red |

**bot.sannysoft.com — fingerprint suite**

| A · plain Playwright | B · this skill |
|:---:|:---:|
| ![A: detected](img/ab-sannysoft-before.png) | ![B: passed](img/ab-sannysoft-after.png) |
| Red rows: WebDriver / UA = HeadlessChrome / WebGL SwiftShader | All green — real Chrome UA, Apple M2 WebGL, `webdriver false` |

## How it works

Three layers do the work — mostly the real browser, barely any hand-written JS:

1. **patchright + Runtime-fix** — hides the CDP `Runtime.enable` headless leak, reports `webdriver: false`. (rebrowser-patches has not shipped code since 2024 and benchmarks like vanilla Playwright; patchright tracks upstream and is actively maintained.)
2. **`channel:'chrome'` + headed** — real UA, GPU/WebGL, canvas, plugins, and `navigator.languages` via `locale`.
3. **Artifact strip** — deletes `window.__pwInitScripts` on every navigation (the `isPlaywright` signature).

The v2.2 insight: *removing* fake `navigator` patches (spoofed plugins, canvas noise, `webdriver` delete…) beats adding them — every fake created a detectable inconsistency. So v2.2 touches nothing on `navigator`.

## Requirements

Node.js 18+ · real Google Chrome (not just Chromium) · headed mode (`headless: false`, display required).

## Credits

Glue + tuning over other people's work: [patchright](https://github.com/Kaliiiiiiiiii-Vinyzu/patchright), [undetected-chromedriver](https://github.com/ultrafunkamsterdam/undetected-chromedriver), real Chrome via `channel:'chrome'` (or a [Moli](https://github.com/lexmount/moli) CDP server), and the detection research that verifies it — [sannysoft](https://bot.sannysoft.com), [rebrowser-bot-detector](https://github.com/rebrowser/rebrowser-bot-detector), [deviceandbrowserinfo](https://deviceandbrowserinfo.com), [browserscan](https://www.browserscan.net), [CreepJS](https://abrahamjuliot.github.io/creepjs/). Original here is the integration: the `createStealthBrowser()` factory, the verified v2.3 recipe, and the agent-facing [`SKILL.md`](skills/playwright-bot-bypass/SKILL.md).

## License

MIT
