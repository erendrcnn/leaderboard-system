import { test, expect } from '@playwright/test';

test.describe('Leaderboard E2E', () => {
  test('renders the public leaderboard top 100', async ({ page }) => {
    await page.goto('/');

    // Wait for the leaderboard container to load
    const lbTop = page.locator('.lb-top');
    await expect(lbTop).toBeVisible({ timeout: 10000 });

    // Verify the header exists
    const header = lbTop.locator('.lb-row--head');
    await expect(header).toBeVisible();

    // Verify there are multiple rows rendered (react-window only renders visible ones, so > 0)
    const rows = lbTop.locator('.lb-row');
    await expect(async () => {
      expect(await rows.count()).toBeGreaterThan(0);
    }).toPass();

    // Check that rank 1 is visible
    const rank1 = rows.first().locator('.lb-rank');
    await expect(rank1).toBeVisible();
  });

  test('shows self-rank window upon entering player id', async ({ page }) => {
    await page.goto('/');

    // Input a player ID to trigger the self-rank window
    // 450 is just a sample ID seeded by our db
    await page.fill('input#self', '450');

    // Wait for the self window to appear
    const selfWindow = page.locator('.lb-self-window');
    await expect(selfWindow).toBeVisible({ timeout: 10000 });

    // Verify the self-rank divider is there
    await expect(selfWindow.locator('.lb-divider')).toBeVisible();

    // Verify there is a row highlighted as 'self'
    const selfRow = selfWindow.locator('.lb-row--self');
    await expect(selfRow).toBeVisible();

    // Verify the username or id is visible within the self window
    const selfName = selfRow.locator('.lb-name');
    await expect(selfName).toBeVisible();
  });

  test('receives live real-time updates and animates', async ({ page }) => {
    // Note: This test assumes `npm run simulate` or live updates are running in the background
    await page.goto('/');

    // Wait for leaderboard to load
    await expect(page.locator('.lb-top')).toBeVisible({ timeout: 10000 });

    // Since the simulate script is constantly changing scores and ranks,
    // we should eventually see an element with an animation class.
    // The classes are .animate-rank-up, .animate-rank-down, .animate-epic-up.

    // We will wait for any rank up animation to happen in the DOM.
    // The simulator fires every 500ms, so this shouldn't take long.
    const animatingRow = page
      .locator('.animate-rank-up, .animate-epic-up, .animate-rank-down')
      .first();
    await expect(animatingRow).toBeVisible({ timeout: 15000 });
  });
});
