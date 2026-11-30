<div align="center">

# playwright-bot-bypass

**Browser automation that reads as a real human Chrome, not a bot.**

[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757)](https://github.com/greekr4/playwright-bot-bypass)
[![Codex · Cursor](https://img.shields.io/badge/Codex%20·%20Cursor-skill-000000)](https://skills.sh)
[![version](https://img.shields.io/badge/version-2.3.0-blue)](https://github.com/greekr4/playwright-bot-bypass/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-green)](LICENSE)
[![detectors](https://img.shields.io/badge/fingerprint%20detectors-6%20pass-brightgreen)](skills/playwright-bot-bypass/SKILL.md)

<img src="img/demo.gif" alt="Same command, same site, side by side: plain Playwright gets 'You are a bot!', while playwright-bot-bypass loads the real page." width="760" />

</div>

A one-import `createStealthBrowser()` that drives a *real* headed Chrome instead of fragile JS fakes. Shipped as a Claude Code plugin and an agent skill.

> **Authorized use only.** QA, accessibility, and research on sites you own or may test. Respect each site's ToS, `robots.txt`, and the law.

## Install

**Claude Code**

```
/plugin marketplace add greekr4/playwright-bot-bypass
/plugin install playwright-bot-bypass@playwright-bot-bypass
```

**Codex · Cursor · any agent** via [skills.sh](https://skills.sh)

```bash
npx skills add greekr4/playwright-bot-bypass          # all detected agents
npx skills add greekr4/playwright-bot-bypass -a codex # Codex only
```

## Quick start

```javascript
// npm install patchright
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

Python? `pip install undetected-chromedriver` then `uc.Chrome()`. For a headless, non-Chromium fingerprint, point the factory at a [Moli](https://github.com/lexmount/moli) CDP server: `{ engine: 'moli', cdpEndpoint: 'http://127.0.0.1:9222' }`.

## What it beats, and what it doesn't

| Passes | Doesn't touch |
|---|---|
| Fingerprint suites, measured 2026-11-30: sannysoft, deviceandbrowserinfo, browserscan, CreepJS, selenium-detector, iphey | IP reputation and rate limits |
| Real UA, WebGL/GPU, canvas, PluginArray, genuine and not JS-spoofed | Behavioral and CAPTCHA gates (Turnstile, DataDome, Kasada) |
| Public YouTube / TikTok / X profiles; logged-out content behind the normal modal | `bot-detector.rebrowser.net`: patchright still trips 2 red (`documentInterception`, `storagePartitioning`) |

Full measured matrix, residual leaks, and troubleshooting live in [`SKILL.md`](skills/playwright-bot-bypass/SKILL.md).

## How it works

- **patchright + Runtime-fix** hides the CDP `Runtime.enable` headless leak and reports `webdriver: false`.
- **`channel:'chrome'` + headed** gives a real UA, GPU/WebGL, canvas, plugins, and `navigator.languages`.
- **Artifact strip** deletes `window.__pwInitScripts` on every navigation. The core insight: *removing* fake `navigator` patches beats adding them, since every fake is a detectable inconsistency.

## Credits

Glue and tuning over other people's work: [patchright](https://github.com/Kaliiiiiiiiii-Vinyzu/patchright), [undetected-chromedriver](https://github.com/ultrafunkamsterdam/undetected-chromedriver), [Moli](https://github.com/lexmount/moli), and the detection research that verifies it ([sannysoft](https://bot.sannysoft.com), [rebrowser-bot-detector](https://github.com/rebrowser/rebrowser-bot-detector), and others listed in [`SKILL.md`](skills/playwright-bot-bypass/SKILL.md)).

## License

MIT
