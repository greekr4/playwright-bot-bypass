#!/usr/bin/env node
/**
 * Bot Detection Test Script
 * Tests if the stealth configuration bypasses bot detection
 *
 * Usage: node bot-detection-test.mjs [--engine chrome|moli]
 * Requires: npm install (patchright), real Chrome; a Moli server for --engine moli
 */

import os from 'node:os';
import path from 'node:path';
import { createStealthBrowser } from './stealth-template.mjs';

async function testBotDetection() {
  const engine = process.argv.includes('--engine') ? process.argv[process.argv.indexOf('--engine') + 1] : 'chrome';
  console.log(`Bot Detection Test Starting (engine: ${engine})...\n`);

  const { browser, page } = await createStealthBrowser({ engine });

  try {
    console.log('Navigating to bot.sannysoft.com...\n');
    await page.goto('https://bot.sannysoft.com', { waitUntil: 'networkidle' });
    await page.waitForSelector('table tr td', { timeout: 10000 });

    const results = await page.evaluate(() => {
      const getResult = (testName) => {
        const rows = document.querySelectorAll('table tr');
        for (const row of rows) {
          const cells = row.querySelectorAll('td');
          if (cells.length >= 2 && cells[0].textContent.includes(testName)) {
            const resultCell = cells[1];
            const isRed = resultCell.style.backgroundColor === 'rgb(255, 102, 102)' ||
                         resultCell.style.backgroundColor === '#ff6666' ||
                         resultCell.classList.contains('failed');
            return {
              value: resultCell.textContent.trim(),
              passed: !isRed && !resultCell.textContent.includes('failed')
            };
          }
        }
        return { value: 'N/A', passed: true };
      };

      return {
        userAgent: getResult('User Agent'),
        webDriver: getResult('WebDriver'),
        webDriverAdvanced: getResult('WebDriver Advanced'),
        chrome: getResult('Chrome'),
        plugins: getResult('Plugins'),
        languages: getResult('Languages'),
        webglVendor: getResult('WebGL Vendor'),
        webglRenderer: getResult('WebGL Renderer')
      };
    });

    console.log('='.repeat(45));
    console.log('           BOT DETECTION RESULTS           ');
    console.log('='.repeat(45) + '\n');

    const tests = [
      ['User Agent', results.userAgent],
      ['WebDriver', results.webDriver],
      ['WebDriver Advanced', results.webDriverAdvanced],
      ['Chrome', results.chrome],
      ['Plugins', results.plugins],
      ['Languages', results.languages],
      // WebGL rows are informational on bot.sannysoft.com (never colored
      // pass/fail), so they are reported but excluded from the pass/fail tally.
      ['WebGL Vendor', results.webglVendor, true],
      ['WebGL Renderer', results.webglRenderer, true]
    ];

    let allPassed = true;
    for (const [name, result, informational] of tests) {
      const status = informational ? 'INFO' : (result.passed ? 'PASS' : 'FAIL');
      if (!informational && !result.passed) allPassed = false;
      console.log(`[${status}] ${name.padEnd(20)} ${result.value.substring(0, 50)}`);
    }

    console.log('\n' + '='.repeat(45));
    if (allPassed) {
      console.log('ALL TESTS PASSED - Bot detection bypassed!');
    } else {
      console.log('SOME TESTS FAILED - May be detected as bot');
    }
    console.log('='.repeat(45) + '\n');

    const outOk = path.join(os.tmpdir(), 'bot-detection-result.png');
    await page.screenshot({ path: outOk });
    console.log(`Screenshot saved: ${outOk}\n`);

    process.exit(allPassed ? 0 : 1);
  } catch (err) {
    console.error('Error:', err.message);
    await page.screenshot({ path: path.join(os.tmpdir(), 'bot-detection-error.png') }).catch(() => {});
    process.exit(1);
  } finally {
    await browser.close();
  }
}

testBotDetection().catch(console.error);
