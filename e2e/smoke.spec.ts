import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('forecast, share link, calibrate, method and about all work under the CSP', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = watchErrors(page);
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:4174/')) external.push(r.url());
  });

  // Forecast renders from the worker.
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Bed State Forecaster' })).toBeVisible();
  await expect(page.locator('.kpi')).toHaveCount(4);
  await expect(page.locator('#hero-title')).toContainText('open beds');
  const busy = page.getByTestId('busy');
  await expect(busy).toContainText('500 simulations');

  // Performance: 500 runs × 14 nights in the worker in under a second.
  const msBase = Number(await busy.getAttribute('data-ms-base'));
  expect(msBase).toBeGreaterThan(0);
  expect(msBase).toBeLessThan(1000);

  // Switching an action off recomputes.
  const before = await page.locator('.kpi .val').first().textContent();
  await page.getByRole('checkbox', { name: /include Open escalation beds/i }).uncheck();
  await expect(busy).toContainText('Updating');
  await expect(busy).toContainText('500 simulations');
  await expect(page.locator('.kpi .val').first()).not.toHaveText(before ?? '');

  // Selecting a night on the heat strip moves the board.
  await page
    .getByRole('button', { name: /^With actions, .*Show on board/ })
    .nth(2)
    .click();
  await expect(page.locator('#hero-title')).not.toContainText('Tonight');

  // A closure that leaves no open beds is refused with a clear message, not Infinity%.
  await page.getByRole('button', { name: '+ Ward or bay closure' }).click();
  await page.locator('#in-coreBeds').fill('10');
  await expect(page.getByRole('alert')).toContainText('Closures leave no open beds');
  await expect(page.locator('body')).not.toContainText('Infinity');
  await page.getByRole('button', { name: 'Remove Ward or bay closure' }).click();
  await page.locator('#in-coreBeds').fill('620');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(busy).toContainText('500 simulations');

  // Share link round-trip into a fresh browser context.
  await page.getByRole('button', { name: 'Flu surge' }).click();
  await expect(
    page.getByRole('group', { name: 'Forecast window' }).getByRole('button', { name: '21', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Copy link to this scenario' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/#\/forecast\?s=v1\./);
  const other = await context.browser()!.newContext();
  const p2 = await other.newPage();
  const errors2 = watchErrors(p2);
  await p2.goto(link);
  await expect(
    p2.getByRole('group', { name: 'Forecast window' }).getByRole('button', { name: '21', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(p2.getByRole('group', { name: 'Demand surge (flu, norovirus)' })).toBeVisible();
  await expect(p2.getByRole('alert')).toHaveCount(0);
  await expect(p2).toHaveURL(/#\/forecast$/);
  expect(errors2).toEqual([]);
  // A tampered link shows a clear error, not a crash.
  await p2.goto('about:blank');
  await p2.goto('./#/forecast?s=v1.AAAA');
  await expect(p2.getByRole('alert')).toContainText('Could not open the shared scenario');
  await other.close();

  // Calibrate on the example history.
  await page.getByRole('link', { name: 'Calibrate' }).click();
  await expect(page.getByText('Aggregate daily counts only')).toBeVisible();
  await page.getByRole('button', { name: 'Load example history' }).click();
  await page.getByRole('button', { name: 'Calibrate and apply' }).click();
  await expect(page.getByText(/Calibrated on 56 days/)).toBeVisible({ timeout: 30_000 });
  const los = Number(await page.locator('#set-losEmerg').inputValue());
  expect(Math.abs(los - 4.2)).toBeLessThanOrEqual(0.3);
  // Bad CSV gives a readable error.
  await page.locator('#csvText').fill('date,emergency_admissions\n2026-02-30,100\n');
  await page.getByRole('button', { name: 'Calibrate and apply' }).click();
  await expect(page.getByRole('alert')).toContainText('Line 2');

  // Method and About.
  await page.getByRole('link', { name: 'Method' }).click();
  await expect(page.locator('article.method')).toHaveCount(9);
  await expect(page.locator('ol.refs li')).toHaveCount(12);
  await page.getByRole('link', { name: 'About' }).click();
  await expect(page.getByText('Amirreza Nadimi Shahraki').first()).toBeVisible();

  // Phone width: nothing overflows sideways.
  await page.setViewportSize({ width: 375, height: 800 });
  await page.getByRole('link', { name: 'Forecast' }).click();
  await expect(page.locator('.kpi')).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
