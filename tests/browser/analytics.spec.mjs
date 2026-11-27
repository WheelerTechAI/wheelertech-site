import { test, expect } from '@playwright/test';

const consentKey = 'wheelertech-analytics-consent';
const measurementId = 'G-TEST123456';

test.beforeEach(async function ({ context }) {
  await context.route('**/*', function (route) {
    const url = route.request().url();
    if (url.startsWith('http://127.0.0.1:4173/')) return route.continue();
    if (url.startsWith('https://www.googletagmanager.com/gtag/js')) {
      return route.fulfill({ contentType: 'text/javascript', body: '// Mock analytics loader. No tracking requests.' });
    }
    return route.abort();
  });
});

async function configureAnalytics(page) {
  await page.route('**/js/analytics-config.js', function (route) {
    return route.fulfill({ contentType: 'text/javascript', body: `window.WHEELERTECH_ANALYTICS = { measurementId: '${measurementId}' };` });
  });
}

test('analytics stays off without a configured ID', async function ({ page }) {
  await page.goto('/');
  await expect(page.locator('.analytics-banner')).toHaveCount(0);
  await expect(page.locator('.privacy-settings')).toBeHidden();
  expect(await page.evaluate(function () { return localStorage.length; })).toBe(0);
  expect(await page.evaluate(function () { return typeof window.gtag; })).toBe('undefined');
});

test('rejecting analytics makes no Google request and preserves the choice', async function ({ page }) {
  let googleRequests = 0;
  page.on('request', function (request) {
    if (request.url().startsWith('https://www.googletagmanager.com')) googleRequests += 1;
  });
  await configureAnalytics(page);
  await page.goto('/');
  await expect(page.locator('.analytics-banner')).toBeVisible();
  expect(googleRequests).toBe(0);
  await page.getByRole('button', { name: 'Reject Analytics' }).click();
  await expect(page.locator('.analytics-banner')).toBeHidden();
  await page.reload();
  await expect(page.locator('.analytics-banner')).toBeHidden();
  expect(googleRequests).toBe(0);
  expect(await page.evaluate(function (key) { return JSON.parse(localStorage.getItem(key)).choice; }, consentKey)).toBe('rejected');
});

test('consented events omit query strings, fragments, and form values', async function ({ page }) {
  await configureAnalytics(page);
  await page.goto('/contact.html?utm_source=linkedin&utm_medium=social&utm_campaign=nonprofit_guide&email=private%40example.invalid#private-fragment');
  await page.getByRole('button', { name: 'Allow Analytics' }).click();
  await page.route('https://formspree.io/f/mrerkank', function (route) {
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.getByLabel('Your Name').fill('Private Person');
  await page.getByLabel('Work Email').fill('private@example.invalid');
  await page.getByLabel('Organization').fill('Private Organization');
  await page.getByLabel('What Would You Like Help With?').fill('Private message text');
  await page.getByRole('button', { name: 'Request a Discovery Call' }).click();
  await expect(page.locator('#form-success')).toBeVisible();
  const queue = await page.evaluate(function () { return window.dataLayer.map(function (item) { return Array.from(item); }); });
  const events = queue.filter(function (item) { return item[0] === 'event'; });
  expect(events.map(function (item) { return item[1]; })).toEqual(['page_view', 'generate_lead']);
  expect(events[0][2].page_location).toBe('http://127.0.0.1:4173/contact.html');
  expect(events[0][2].campaign_source).toBe('linkedin');
  expect(JSON.stringify(queue)).not.toMatch(/private@|Private Person|Private Organization|Private message|private-fragment|email=/);
});

test('withdrawing consent stops event collection in every open tab', async function ({ page, context }) {
  await configureAnalytics(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Allow Analytics' }).click();
  const second = await context.newPage();
  await configureAnalytics(second);
  await second.goto('/resources.html');
  expect(await second.evaluate(function () { return window.dataLayer.length; })).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Analytics Preferences' }).click();
  await page.getByRole('button', { name: 'Reject Analytics' }).click();
  await expect.poll(function () { return second.evaluate(function (id) { return window['ga-disable-' + id]; }, measurementId); }).toBe(true);
  const before = await second.evaluate(function () { return window.dataLayer.length; });
  await second.evaluate(function () { document.dispatchEvent(new CustomEvent('wheelertech:contact-success')); });
  expect(await second.evaluate(function () { return window.dataLayer.length; })).toBe(before);
});

test('unknown paths and malformed campaign parameters are normalized', async function ({ page }) {
  await configureAnalytics(page);
  await page.goto('/missing/private-person?utm_source=private%40example.invalid&utm_campaign=valid_campaign');
  await page.getByRole('button', { name: 'Allow Analytics' }).click();
  const queue = await page.evaluate(function () { return window.dataLayer.map(function (item) { return Array.from(item); }); });
  const event = queue.find(function (item) { return item[0] === 'event'; });
  expect(event[2].page_path).toBe('/404.html');
  expect(event[2].campaign_source).toBeUndefined();
  expect(JSON.stringify(queue)).not.toMatch(/private-person|private@/);
});

test('expired consent asks again without loading analytics', async function ({ page }) {
  await configureAnalytics(page);
  await page.goto('/');
  await page.evaluate(function (key) {
    localStorage.setItem(key, JSON.stringify({ choice: 'accepted', savedAt: Date.now() - 181 * 24 * 60 * 60 * 1000 }));
  }, consentKey);
  await page.reload();
  await expect(page.locator('.analytics-banner')).toBeVisible();
  expect(await page.evaluate(function () { return typeof window.gtag; })).toBe('undefined');
});