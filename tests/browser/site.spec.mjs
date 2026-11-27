import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const pages = [
  '/', '/services.html', '/claude-practice.html', '/about.html', '/work.html',
  '/contact.html', '/resources.html', '/missionreach-case-study.html',
  '/nonprofit-ai-readiness-checklist.html', '/nonprofit-ai-acceptable-use-policy.html',
  '/privacy.html', '/404.html'
];

test.beforeEach(async function ({ context }) {
  await context.route('**/*', function (route) {
    if (new URL(route.request().url()).origin === 'http://127.0.0.1:4173') route.continue();
    else route.abort();
  });
});

for (const url of pages) {
  test(`layout and accessibility: ${url}`, async function ({ page }) {
    const errors = [];
    const failedAssets = [];
    page.on('pageerror', function (error) { errors.push(error.message); });
    page.on('response', function (response) {
      if (response.url().startsWith('http://127.0.0.1:4173') && response.status() >= 400) failedAssets.push(response.url());
    });
    await page.goto(url);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('.analytics-banner')).toHaveCount(0);
    expect(await page.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth; })).toBe(true);
    expect(errors).toEqual([]);
    expect(failedAssets).toEqual([]);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
  });
}

test('navigation has keyboard and touch disclosure state', async function ({ page }, testInfo) {
  await page.goto('/');
  if (testInfo.project.name === 'phone') {
    await page.locator('.nav-toggle').click();
    await expect(page.locator('.nav-toggle')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav-links')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.nav-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.nav-toggle')).toBeFocused();
  } else {
    const toggle = page.locator('.nav-dropdown-toggle');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav-dropdown')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
  }
});

test('decorative backgrounds load and remain static under reduced motion', async function ({ page }) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  expect(await page.locator('.hero').evaluate(function (element) { return getComputedStyle(element, '::before').backgroundImage; })).toContain('mission-network.svg');
  expect(await page.locator('.section-alt').first().evaluate(function (element) { return getComputedStyle(element).backgroundImage; })).toContain('mission-contours.svg');
  expect(await page.locator('.hero').evaluate(function (element) { return getComputedStyle(element, '::before').pointerEvents; })).toBe('none');
  expect(await page.evaluate(function () { return getComputedStyle(document.documentElement).scrollBehavior; })).toBe('auto');
});

async function fillInquiry(page) {
  await page.getByLabel('Your Name').fill('Test Inquiry');
  await page.getByLabel('Work Email').fill('test@example.invalid');
  await page.getByLabel('Organization', { exact: false }).fill('Test Organization');
  await page.getByLabel('What Would You Like Help With?').fill('This is a mocked test, not a real inquiry.');
}

test('contact validates, sends exactly once, and announces confirmed success', async function ({ page }) {
  let submissions = 0;
  let pendingRoute;
  await page.route('https://formspree.io/f/mrerkank', function (route) {
    submissions += 1;
    pendingRoute = route;
  });
  await page.goto('/contact.html');
  const button = page.locator('#contact-form button[type="submit"]');
  await button.click();
  expect(submissions).toBe(0);
  await fillInquiry(page);
  await button.click();
  await expect(button).toBeDisabled();
  await expect.poll(function () { return submissions; }).toBe(1);
  await page.locator('#contact-form').evaluate(function (form) { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  expect(submissions).toBe(1);
  expect(pendingRoute.request().method()).toBe('POST');
  expect(pendingRoute.request().postData()).toContain('Test Organization');
  await pendingRoute.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  await expect(page.locator('#form-success')).toBeVisible();
  await expect(page.locator('#form-success')).toBeFocused();
  await expect(page.locator('#contact-form')).toBeHidden();
});

test('contact retains the message on HTTP failure and supports retry', async function ({ page }) {
  let submissions = 0;
  await page.route('https://formspree.io/f/mrerkank', function (route) {
    submissions += 1;
    return route.fulfill({ status: submissions === 1 ? 422 : 200, contentType: 'application/json', body: '{}' });
  });
  await page.goto('/contact.html');
  await fillInquiry(page);
  await page.getByRole('button', { name: 'Request a Discovery Call' }).click();
  await expect(page.locator('#form-error')).toBeVisible();
  await expect(page.locator('#form-error')).toBeFocused();
  await expect(page.getByLabel('Your Name')).toHaveValue('Test Inquiry');
  await page.getByRole('button', { name: 'Request a Discovery Call' }).click();
  await expect(page.locator('#form-success')).toBeVisible();
  expect(submissions).toBe(2);
});

test('contact handles network failures without clearing user input', async function ({ page }) {
  await page.route('https://formspree.io/f/mrerkank', function (route) { return route.abort(); });
  await page.goto('/contact.html');
  await fillInquiry(page);
  await page.getByRole('button', { name: 'Request a Discovery Call' }).click();
  await expect(page.locator('#form-error')).toBeVisible();
  await expect(page.getByLabel('Your Name')).toHaveValue('Test Inquiry');
  await expect(page.getByRole('button', { name: 'Request a Discovery Call' })).toBeEnabled();
});

test('contact times out with a clear recovery message', async function ({ page }) {
  let pendingRoute;
  await page.route('https://formspree.io/f/mrerkank', function (route) { pendingRoute = route; });
  await page.clock.install();
  await page.goto('/contact.html');
  await fillInquiry(page);
  await page.getByRole('button', { name: 'Request a Discovery Call' }).click();
  await expect.poll(function () { return Boolean(pendingRoute); }).toBe(true);
  await page.clock.fastForward(15001);
  await expect(page.locator('#form-error')).toContainText('timed out');
  await expect(page.getByLabel('Your Name')).toHaveValue('Test Inquiry');
  await expect(page.getByRole('button', { name: 'Request a Discovery Call' })).toBeEnabled();
});

test('contact falls back to native submission without JavaScript', async function ({ browser }) {
  const context = await browser.newContext({ javaScriptEnabled: false });
  await context.route('**/*', function (route) {
    if (route.request().url().startsWith('http://127.0.0.1:4173')) return route.continue();
    if (route.request().url() === 'https://formspree.io/f/mrerkank') return route.fulfill({ contentType: 'text/html', body: '<h1>Mock submission received</h1>' });
    return route.abort();
  });
  try {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4173/contact.html');
    await fillInquiry(page);
    await page.getByRole('button', { name: 'Request a Discovery Call' }).click();
    await expect(page.getByRole('heading', { name: 'Mock submission received' })).toBeVisible();
  } finally { await context.close(); }
});

test('guides support checks and a readable print layout without storing data', async function ({ page }) {
  await page.goto('/nonprofit-ai-readiness-checklist.html');
  await expect(page.getByRole('checkbox')).toHaveCount(12);
  await page.getByLabel('1. Have we named an accountable owner?', { exact: true }).check();
  expect(await page.evaluate(function () { return localStorage.length; })).toBe(0);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.nav')).toBeHidden();
  await expect(page.locator('.article-aside')).toBeHidden();
  await expect(page.locator('article')).toBeVisible();
});

test('unknown nested URL retains usable root-relative assets and links', async function ({ page }) {
  const response = await page.goto('/missing/nested/page');
  expect(response.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'That Page Was Not Found.' })).toBeVisible();
  expect(await page.locator('h1').evaluate(function (element) { return getComputedStyle(element).color; })).toBe('rgb(255, 255, 255)');
  await page.locator('.resource-card[href="/"]').click();
  await expect(page).toHaveURL('http://127.0.0.1:4173/');
});