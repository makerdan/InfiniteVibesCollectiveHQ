import { expect, test } from '@playwright/test';

const viewports = [
  { width: 320, height: 860 },
  { width: 402, height: 860 },
];
const mobileShellViewports = [
  { width: 320, height: 640 },
  { width: 402, height: 860 },
  { width: 740, height: 360 },
];
const hqShellTestUrl = `http://127.0.0.1:${process.env.HQ_TEST_PORT ?? 21384}/hq/dashboard`;

async function expectNoHorizontalPageOverflow(page: import('@playwright/test').Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
  }));
  expect(dimensions.page, `page width ${dimensions.page}px exceeds viewport ${dimensions.viewport}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
}

async function expectLandingHeaderLabelsNotToOverlap(page: import('@playwright/test').Page) {
  const overlaps = await page.evaluate(() => {
    const brand = document.querySelector('.landing-top .auth-brand')?.getBoundingClientRect();
    const edition = document.querySelector('.landing-edition')?.getBoundingClientRect();
    if (!brand || !edition) return false;
    return brand.left < edition.right && brand.right > edition.left && brand.top < edition.bottom && brand.bottom > edition.top;
  });
  expect(overlaps, 'landing brand overlaps the edition label').toBe(false);
}

async function expectTextAndControlsFit(page: import('@playwright/test').Page, rootSelector: string) {
  const issues = await page.locator(rootSelector).evaluateAll((roots) => {
    const selectors = [
      '.cl-headerTitle',
      '.cl-headerSubtitle',
      '.cl-formFieldLabel',
      '.cl-footerActionText',
      '.cl-footerActionLink',
      '.cl-socialButtonsBlockButtonText',
      '.field-label',
      '.form-label',
      '.fixture-long-label',
      '.btn',
      '.cl-formButtonPrimary',
      '.cl-socialButtonsBlockButton',
      'input',
      'textarea',
      'select',
    ].join(',');
    const problems: string[] = [];

    for (const root of roots) {
      const rootRect = root.getBoundingClientRect();
      if (rootRect.left < -1 || rootRect.right > window.innerWidth + 1) {
        problems.push(`${root.className || root.tagName} extends outside viewport`);
      }
      for (const element of root.querySelectorAll<HTMLElement>(selectors)) {
        if (element.getClientRects().length === 0) continue;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (rect.left < rootRect.left - 1 || rect.right > rootRect.right + 1) {
          problems.push(`${element.className || element.tagName} extends outside its form`);
        }
        if (element.scrollWidth > element.clientWidth + 2 && style.overflowX !== 'auto' && style.overflowX !== 'scroll') {
          problems.push(`${element.className || element.tagName} clips horizontally (${element.scrollWidth}px > ${element.clientWidth}px)`);
        }
        if (element.scrollHeight > element.clientHeight + 2 && style.overflowY !== 'auto' && style.overflowY !== 'scroll') {
          problems.push(`${element.className || element.tagName} clips vertically (${element.scrollHeight}px > ${element.clientHeight}px)`);
        }
      }
    }
    return problems;
  });
  expect(issues, issues.join('\n')).toEqual([]);
}

for (const viewport of viewports) {
  test.describe(`${viewport.width}px wide`, () => {
    test.use({ viewport });

    test('public landing labels, entry button, and footer fit', async ({ page }) => {
      await page.goto('/hq/');
      await expect(page.getByRole('heading', { name: /make room for the music/i })).toBeVisible();
      await expect(page.getByTestId('link-sign-in')).toBeVisible();
      await expect(page.locator('.landing-bottom')).toBeVisible();
      await expectNoHorizontalPageOverflow(page);
      await expectLandingHeaderLabelsNotToOverlap(page);
      await expectTextAndControlsFit(page, '.landing');
    });

    test('sign-in labels, input, buttons, and footer action fit', async ({ page }) => {
      await page.goto('/hq/sign-in');
      const card = page.locator('.cl-cardBox');
      await expect(card).toBeVisible({ timeout: 30_000 });
      await expect(card.locator('input, textarea, select').first()).toBeVisible({ timeout: 30_000 });
      await expect(card.locator('.cl-footerActionLink')).toBeVisible();
      await expectNoHorizontalPageOverflow(page);
      await expectTextAndControlsFit(page, '.cl-cardBox');
    });

    test('sign-up labels, input, buttons, and footer action fit', async ({ page }) => {
      await page.goto('/hq/sign-up');
      const card = page.locator('.cl-cardBox');
      await expect(card).toBeVisible({ timeout: 30_000 });
      await expect(card.locator('input, textarea, select').first()).toBeVisible({ timeout: 30_000 });
      await expect(card.locator('.cl-footerActionLink')).toBeVisible();
      await expectNoHorizontalPageOverflow(page);
      await expectTextAndControlsFit(page, '.cl-cardBox');
    });

    test('studio form labels, inputs, buttons, and footer actions fit', async ({ page }) => {
      await page.goto('/hq/');
      await page.evaluate(() => {
        const fixture = document.createElement('section');
        fixture.className = 'modal-scrim';
        fixture.setAttribute('aria-label', 'Responsive form check');
        fixture.innerHTML = `
          <div class="modal-card" role="group" aria-label="Create release form">
            <div class="modal-top"><span class="modal-kicker">NEW RELEASE RECORD</span></div>
            <h2>Start a new release.</h2>
            <label class="field-label fixture-long-label" for="fixture-release-title">A long release title label that should wrap without clipping</label>
            <input class="text-input" id="fixture-release-title" placeholder="Enter a release title">
            <label class="field-label fixture-long-label" for="fixture-release-notes">Additional context worth keeping with this release record</label>
            <textarea class="text-input textarea" id="fixture-release-notes" placeholder="Notes"></textarea>
            <div class="modal-actions">
              <button class="btn btn-quiet" type="button">Cancel and return to the release archive</button>
              <button class="btn btn-copper" type="button">Create this release record</button>
            </div>
          </div>`;
        document.body.append(fixture);
      });
      await expect(page.getByRole('group', { name: 'Create release form' })).toBeVisible();
      await expectNoHorizontalPageOverflow(page);
      await expectTextAndControlsFit(page, '[aria-label="Responsive form check"]');
    });
  });
}

for (const viewport of mobileShellViewports) {
  test.describe(`HQ mobile navigation at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test.beforeEach(async ({ page }) => {
      await page.goto(hqShellTestUrl);
      await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
      await expectNoHorizontalPageOverflow(page);
    });

    test('announces drawer state, traps keyboard focus, and closes with Escape', async ({ page }) => {
      const menu = page.getByTestId('button-mobile-menu');
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await menu.click();

      const drawer = page.getByRole('dialog', { name: 'Studio navigation' });
      await expect(drawer).toBeVisible();
      await expect(drawer).toHaveAttribute('aria-modal', 'true');
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByTestId('button-mobile-scrim')).toBeVisible();
      await expect(page.getByTestId('button-close-mobile-menu')).toBeFocused();

      await page.keyboard.press('Shift+Tab');
      await expect(page.getByTestId('button-sign-out')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.getByTestId('button-close-mobile-menu')).toBeFocused();
      await page.keyboard.press('Escape');

      await expect(drawer).toBeHidden();
      await expect(page.getByTestId('button-mobile-scrim')).toHaveCount(0);
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(menu).toBeFocused();
      await expectNoHorizontalPageOverflow(page);
    });

    test('closes from the scrim and restores the page', async ({ page }) => {
      const menu = page.getByTestId('button-mobile-menu');
      await menu.click();
      await expect(page.getByRole('dialog', { name: 'Studio navigation' })).toBeVisible();

      const viewportWidth = page.viewportSize()!.width;
      await page.getByTestId('button-mobile-scrim').click({
        position: { x: viewportWidth - 8, y: 24 },
      });

      await expect(page.getByRole('dialog', { name: 'Studio navigation' })).toBeHidden();
      await expect(page.getByTestId('button-mobile-scrim')).toHaveCount(0);
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(menu).toBeFocused();
      await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
      await expectNoHorizontalPageOverflow(page);
    });

    test('closes after choosing a destination and keeps sidebar controls reachable', async ({ page }) => {
      const menu = page.getByTestId('button-mobile-menu');
      await menu.click();

      const drawer = page.getByRole('dialog', { name: 'Studio navigation' });
      const settingsLink = page.getByTestId('link-nav-settings');
      await expect(settingsLink).toBeVisible();
      await settingsLink.click();

      await expect(page).toHaveURL(/\/hq\/settings$/);
      await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
      await expect(drawer).toBeHidden();
      await expect(page.getByTestId('button-mobile-scrim')).toHaveCount(0);
      await expect(page.getByTestId('button-mobile-menu')).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByTestId('button-mobile-menu')).toBeFocused();
      await expectNoHorizontalPageOverflow(page);

      await page.getByTestId('button-mobile-menu').click();
      const signOut = page.getByTestId('button-sign-out');
      await expect(signOut).toBeVisible();
      const controls = await page.locator('.sidebar .nav-link, .sidebar .profile-row').all();
      for (const control of controls) {
        await control.scrollIntoViewIfNeeded();
        const bounds = await control.boundingBox();
        expect(bounds).not.toBeNull();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
        expect(bounds!.y).toBeGreaterThanOrEqual(0);
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
        expect(bounds!.height).toBeGreaterThanOrEqual(44);
      }
      await expectNoHorizontalPageOverflow(page);
    });
  });
}

test.describe('HQ mobile navigation after rotation', () => {
  test.use({ viewport: { width: 402, height: 860 } });

  test('keeps drawer focus and controls usable after rotating to landscape', async ({ page }) => {
    await page.goto(hqShellTestUrl);
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();

    const menu = page.getByTestId('button-mobile-menu');
    await menu.click();
    const drawer = page.getByRole('dialog', { name: 'Studio navigation' });
    const signOut = page.getByTestId('button-sign-out');
    await expect(drawer).toBeVisible();

    await signOut.focus();
    await expect(signOut).toBeFocused();
    await page.setViewportSize({ width: 740, height: 360 });

    await expect(drawer).toBeVisible();
    await expect(signOut).toBeFocused();
    const focusedBounds = await signOut.boundingBox();
    expect(focusedBounds).not.toBeNull();
    expect(focusedBounds!.y).toBeGreaterThanOrEqual(0);
    expect(focusedBounds!.y + focusedBounds!.height).toBeLessThanOrEqual(360);

    const controls = await page.locator('.sidebar .nav-link, .sidebar .profile-row').all();
    for (const control of controls) {
      await control.scrollIntoViewIfNeeded();
      const bounds = await control.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(740);
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(360);
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
    }
    await expectNoHorizontalPageOverflow(page);

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
    await expectNoHorizontalPageOverflow(page);
  });
});
