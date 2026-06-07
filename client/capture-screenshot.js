/* global console */

import { chromium } from 'playwright';

(async () => {
  console.log('Launching browser...');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  console.log('Navigating to http://localhost:8080...');
  await page.goto('http://localhost:8080');

  console.log('Waiting for leaderboard to load...');
  await page.waitForTimeout(3000);

  console.log('Taking screenshot...');
  await page.screenshot({ path: '../screenshot.png' });

  await browser.close();
  console.log('Done! Screenshot saved to ../screenshot.png');
})();
