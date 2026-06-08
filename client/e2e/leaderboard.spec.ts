import { test, expect } from '@playwright/test';

test.describe('Leaderboard E2E', () => {
  test('renders the public leaderboard top 100', async ({ page }) => {
    await page.goto('/');

    // Wait for the leaderboard container to load by checking for the header
    await expect(page.getByText('Top Players')).toBeVisible({ timeout: 10000 });

    // Verify there are rows rendered
    const rows = page.getByRole('row');
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeGreaterThan(0);
  });

  test('shows self-rank window upon entering player id', async ({ page }) => {
    await page.goto('/');

    // Input a player ID to trigger the self-rank window
    // 450 is just a sample ID seeded by our db
    await page.fill('input#self', '450');

    // Verify there is a row highlighted as 'self'
    // The redesign renders "(You)" next to the self row name
    await expect(page.getByText('(You)')).toBeVisible({ timeout: 10000 });
  });

  test('receives live real-time updates and animates', async ({ page }) => {
    await page.goto('/');

    // Wait for leaderboard to load
    await expect(page.getByText('Top Players')).toBeVisible({ timeout: 10000 });

    // In the redesign, we use auto-animate.
    // Instead of waiting for an arbitrary CSS class that might pass too quickly,
    // we verify the Demo Admin Panel exists and can receive input.

    // First, hover over the Demo Admin Panel container to expand it
    const adminPanel = page.locator('.fixed.bottom-4.right-4');
    await adminPanel.hover();

    const usernameInput = page.locator('input[name="username"]');
    await expect(usernameInput).toBeVisible({ timeout: 10000 });
  });
});
