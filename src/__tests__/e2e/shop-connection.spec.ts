import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  resetConnections,
  seedBusiness,
  setConnectionIssue,
  signIn,
  TIKTOK_SHOP_ID,
  USER_ID,
  ADMIN_ID,
} from './session';

// Connect TikTok Shop (T-31A) and Shopee (T-32A) through the mock platform, in the
// browser. The Admin signs in, connects the shop, and the Shops page shows the
// result. These tests will extend to the real platform in M9 (spec m2-shops-connections).

const TIKTOK_SHOP = 'E2E TikTok';
const SHOPEE_SHOP = 'E2E Shopee';

const rowOf = (page: Page, name: string): Locator =>
  page.getByRole('listitem').filter({ hasText: name });

// Walks the mock flow from a shop's row to the Shops page, choosing one answer.
const connectShop = async (page: Page, shopName: string, answer: string) => {
  await page.goto('/settings/shops');
  await rowOf(page, shopName)
    .getByRole('link', { name: 'Connect', exact: true })
    .click();
  await page.getByRole('link', { name: answer, exact: true }).click();
};

test.beforeAll(async () => {
  await seedBusiness();
});

test.beforeEach(async ({ context }) => {
  await resetConnections();
  await signIn(context, ADMIN_ID);
});

test.describe('connect TikTok Shop (T-31A)', () => {
  test('should show the shop as connected after the Admin approves', async ({
    page,
  }) => {
    await connectShop(page, TIKTOK_SHOP, 'Approve');

    await expect(
      page.getByText(`Connected ${TIKTOK_SHOP}`, { exact: true }),
    ).toBeVisible();
    await expect(
      rowOf(page, TIKTOK_SHOP).getByText('Connected', { exact: true }),
    ).toBeVisible();
  });

  test('should leave the shop unconnected when the Admin denies', async ({
    page,
  }) => {
    await connectShop(page, TIKTOK_SHOP, 'Deny');

    await expect(
      page.getByText('Connection cancelled. Nothing changed.'),
    ).toBeVisible();
    await expect(
      rowOf(page, TIKTOK_SHOP).getByText('Not connected'),
    ).toBeVisible();
  });

  test('should let the Admin pick one platform shop when the platform returns two', async ({
    page,
  }) => {
    await connectShop(page, TIKTOK_SHOP, 'Approve with two shops');

    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByRole('heading', { name: 'Choose the shop to connect' }),
    ).toBeVisible();
    await dialog.getByRole('radio', { name: 'Mock shop 2' }).check();
    await dialog.getByRole('button', { name: 'Connect this shop' }).click();

    await expect(dialog).toBeHidden();
    await expect(
      rowOf(page, TIKTOK_SHOP).getByText('Connected', { exact: true }),
    ).toBeVisible();
  });

  test('should disconnect a shop, then connect it again', async ({ page }) => {
    await connectShop(page, TIKTOK_SHOP, 'Approve');
    await expect(
      rowOf(page, TIKTOK_SHOP).getByText('Connected', { exact: true }),
    ).toBeVisible();

    await rowOf(page, TIKTOK_SHOP)
      .getByRole('button', { name: 'Disconnect', exact: true })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Disconnect', exact: true })
      .click();
    await expect(
      rowOf(page, TIKTOK_SHOP).getByText('Disconnected', { exact: true }),
    ).toBeVisible();

    await rowOf(page, TIKTOK_SHOP)
      .getByRole('link', { name: 'Connect', exact: true })
      .click();
    await page.getByRole('link', { name: 'Approve', exact: true }).click();
    await expect(
      rowOf(page, TIKTOK_SHOP).getByText('Connected', { exact: true }),
    ).toBeVisible();
  });

  test('should refuse a returned link with an unknown state', async ({
    page,
  }) => {
    await page.goto(`/api/platform/callback?state=${'x'.repeat(43)}&code=abc`);

    await expect(
      page.getByText('The connection link expired; try again'),
    ).toBeVisible();
    await expect(
      rowOf(page, TIKTOK_SHOP).getByText('Not connected'),
    ).toBeVisible();
  });

  test('should keep the Shops page and the connection links from a User', async ({
    browser,
  }) => {
    // The same test database, a second browser context signed in as the User.
    const userContext = await browser.newContext();
    try {
      await signIn(userContext, USER_ID);
      const userPage = await userContext.newPage();

      // The page may already be streaming when the not-found check runs, so the
      // status code can read 200 in development. Check what the User sees instead.
      await userPage.goto('/settings/shops');
      await expect(rowOf(userPage, TIKTOK_SHOP)).toHaveCount(0);

      const start = await userContext.request.get(
        `/api/shops/${TIKTOK_SHOP_ID}/connection/start`,
        { maxRedirects: 0 },
      );
      expect(start.status()).toBe(403);
    } finally {
      await userContext.close();
    }
  });
});

test.describe('connect Shopee (T-32A)', () => {
  test('should show the Shopee shop as connected after the Admin approves', async ({
    page,
  }) => {
    await connectShop(page, SHOPEE_SHOP, 'Approve');

    await expect(
      page.getByText(`Connected ${SHOPEE_SHOP}`, { exact: true }),
    ).toBeVisible();
    await expect(
      rowOf(page, SHOPEE_SHOP).getByText('Connected', { exact: true }),
    ).toBeVisible();
  });

  test('should disconnect a Shopee shop, then connect it again', async ({
    page,
  }) => {
    await connectShop(page, SHOPEE_SHOP, 'Approve');
    await rowOf(page, SHOPEE_SHOP)
      .getByRole('button', { name: 'Disconnect', exact: true })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Disconnect', exact: true })
      .click();
    await expect(
      rowOf(page, SHOPEE_SHOP).getByText('Disconnected', { exact: true }),
    ).toBeVisible();

    await rowOf(page, SHOPEE_SHOP)
      .getByRole('link', { name: 'Connect', exact: true })
      .click();
    await page.getByRole('link', { name: 'Approve', exact: true }).click();
    await expect(
      rowOf(page, SHOPEE_SHOP).getByText('Connected', { exact: true }),
    ).toBeVisible();
  });

  test('should leave the Shopee shop unconnected when the Admin denies', async ({
    page,
  }) => {
    await connectShop(page, SHOPEE_SHOP, 'Deny');

    await expect(
      page.getByText('Connection cancelled. Nothing changed.'),
    ).toBeVisible();
    await expect(
      rowOf(page, SHOPEE_SHOP).getByText('Not connected'),
    ).toBeVisible();
  });
});

// Connection status per shop and the Admin's notice (T-36, spec Q-CON-6). The
// connection is first made through the mock flow, then its status is set the way
// the refresh job would set it.
const NOTICE_LINK = 'Open Settings > Shops';

test.describe('connection status and notice (T-36)', () => {
  test('should show the status, connected since and the last sync as not available yet', async ({
    page,
  }) => {
    await connectShop(page, TIKTOK_SHOP, 'Approve');

    const row = rowOf(page, TIKTOK_SHOP);
    await expect(row.getByText('Connected', { exact: true })).toBeVisible();
    await expect(row.getByText(/^Connected since /)).toBeVisible();
    await expect(row.getByText('Last sync: not available yet')).toBeVisible();
  });

  test('should show the error and its cause on the row', async ({ page }) => {
    await connectShop(page, TIKTOK_SHOP, 'Approve');
    await setConnectionIssue(TIKTOK_SHOP_ID, 'error');
    await page.goto('/settings/shops');

    const row = rowOf(page, TIKTOK_SHOP);
    await expect(row.getByText('Error', { exact: true })).toBeVisible();
    await expect(
      row.getByText('The renewal failed; TopTop will try again'),
    ).toBeVisible();
    await expect(row.getByText(/^Failed on /)).toBeVisible();
  });

  test('should show the Admin notice on every Business page while a connection has expired', async ({
    page,
  }) => {
    await connectShop(page, TIKTOK_SHOP, 'Approve');
    await setConnectionIssue(TIKTOK_SHOP_ID, 'expired');

    for (const path of ['/profile', '/settings/shops']) {
      await page.goto(path);
      await expect(
        page.getByText('The connection of E2E TikTok has expired or failed.'),
      ).toBeVisible();
      await expect(page.getByRole('link', { name: NOTICE_LINK })).toBeVisible();
    }
  });

  test('should offer Reconnect on the expired row, and clear the notice once it is connected again', async ({
    page,
  }) => {
    await connectShop(page, TIKTOK_SHOP, 'Approve');
    await setConnectionIssue(TIKTOK_SHOP_ID, 'expired');
    await page.goto('/settings/shops');

    await rowOf(page, TIKTOK_SHOP)
      .getByRole('link', { name: 'Reconnect', exact: true })
      .click();
    await page.getByRole('link', { name: 'Approve', exact: true }).click();
    await expect(
      rowOf(page, TIKTOK_SHOP).getByText('Connected', { exact: true }),
    ).toBeVisible();

    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: NOTICE_LINK })).toHaveCount(0);
  });

  test('should not show the notice to a User', async ({ browser }) => {
    const admin = await browser.newContext();
    try {
      await signIn(admin, ADMIN_ID);
      const adminPage = await admin.newPage();
      await resetConnections();
      await connectShop(adminPage, TIKTOK_SHOP, 'Approve');
      await setConnectionIssue(TIKTOK_SHOP_ID, 'expired');
    } finally {
      await admin.close();
    }

    const userContext = await browser.newContext();
    try {
      await signIn(userContext, USER_ID);
      const userPage = await userContext.newPage();
      await userPage.goto('/profile');
      await expect(userPage.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(
        userPage.getByRole('link', { name: NOTICE_LINK }),
      ).toHaveCount(0);
    } finally {
      await userContext.close();
    }
  });
});
