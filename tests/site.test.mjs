import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { HtmlValidate } from 'html-validate';
import { createSiteServer, siteRoot } from '../scripts/serve.mjs';

const origin = 'https://wheelertech.ai';
const pages = (await readdir(siteRoot)).filter(function (file) { return file.endsWith('.html'); });
const validator = new HtmlValidate({ extends: ['html-validate:recommended'] });
const source = new Map();

for (const file of pages) source.set(file, await readFile(path.join(siteRoot, file), 'utf8'));

test('public pages have valid HTML and accurate metadata', async function (t) {
  const titles = new Set();
  const descriptions = new Set();
  for (const [file, html] of source) {
    await t.test(file, async function () {
      const report = await validator.validateString(html, file);
      const findings = report.results.flatMap(function (result) { return result.messages; });
      assert.equal(report.valid, true, JSON.stringify(findings, null, 2));
      assert.equal((html.match(/<h1\b/g) || []).length, 1);
      assert.equal((html.match(/<main\b/g) || []).length, 1);
      assert.match(html, /class="skip-link"/);
      assert.match(html, /aria-controls="primary-navigation"/);

      const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(function (match) { return match[1]; });
      assert.equal(new Set(ids).size, ids.length, 'Duplicate element IDs');
      for (const match of html.matchAll(/aria-(?:controls|labelledby|describedby)="([^"]+)"/g)) {
        for (const id of match[1].split(' ')) assert.ok(ids.includes(id), `Missing ARIA target ${id}`);
      }

      if (file === '404.html') {
        assert.match(html, /name="robots" content="noindex/);
        return;
      }

      const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
      const description = html.match(/name="description" content="([^"]+)"/)?.[1];
      assert.ok(title && !titles.has(title), 'Missing or duplicate title');
      assert.ok(description && description.length < 160 && !descriptions.has(description), 'Invalid description');
      titles.add(title);
      descriptions.add(description);
      const canonical = origin + (file === 'index.html' ? '/' : '/' + file);
      assert.ok(html.includes(`rel="canonical" href="${canonical}"`));
      assert.ok(html.includes(`property="og:url" content="${canonical}"`));
      assert.match(html, /name="twitter:card" content="summary_large_image"/);
      assert.match(html, /property="og:image:width" content="1200"/);
      assert.match(html, /property="og:image:height" content="630"/);
      const structuredData = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
      assert.ok(structuredData.length > 0);
      for (const match of structuredData) assert.equal(JSON.parse(match[1])['@context'], 'https://schema.org');
    });
  }
});

test('local links, fragment targets, and assets exist', async function () {
  for (const [file, html] of source) {
    for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const reference = match[1];
      const url = new URL(reference, origin + '/' + file);
      if (url.origin !== origin) continue;
      const localFile = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
      await access(path.join(siteRoot, localFile));
      if (url.hash && source.has(localFile)) {
        const id = decodeURIComponent(url.hash.slice(1));
        assert.ok(source.get(localFile).includes(`id="${id}"`), `${file}: missing ${reference}`);
      }
    }
  }
  const css = await readFile(path.join(siteRoot, 'css/styles.css'), 'utf8');
  for (const match of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
    await access(path.resolve(siteRoot, 'css', match[1]));
  }
});

test('sitemap covers every indexable page and social image dimensions match', async function () {
  const sitemap = await readFile(path.join(siteRoot, 'sitemap.xml'), 'utf8');
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(function (match) { return match[1]; });
  const expected = pages.filter(function (file) { return file !== '404.html'; }).map(function (file) {
    return origin + (file === 'index.html' ? '/' : '/' + file);
  });
  assert.deepEqual(locations.toSorted(), expected.toSorted());
  const robots = await readFile(path.join(siteRoot, 'robots.txt'), 'utf8');
  assert.ok(robots.includes('Sitemap: ' + origin + '/sitemap.xml'));
  const png = await readFile(path.join(siteRoot, 'assets/images/social-card.png'));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

test('contact and analytics remain progressively enhanced', async function () {
  const html = source.get('contact.html');
  assert.match(html, /action="https:\/\/formspree\.io\/f\/mrerkank" method="post"/);
  assert.equal((html.match(/<(?:input|textarea)\b[^>]*\brequired/g) || []).length, 4);
  assert.ok(!html.includes('@formspree/ajax'));
  assert.ok(!html.includes('initForm'));
  assert.match(html, /id="form-success"[^>]+hidden/);
  assert.match(html, /id="form-error"[^>]+hidden/);
  const config = await readFile(path.join(siteRoot, 'js/analytics-config.js'), 'utf8');
  assert.match(config, /measurementId: ''/);
  const css = await readFile(path.join(siteRoot, 'css/styles.css'), 'utf8');
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /pointer-events: none/);
  assert.ok(!css.includes('transition: all'));
});

test('unknown pages are genuine 404s and private development paths are not served', async function (t) {
  const config = JSON.parse(await readFile(path.join(siteRoot, 'staticwebapp.config.json'), 'utf8'));
  assert.ok(!config.navigationFallback);
  assert.deepEqual(config.responseOverrides['404'], { rewrite: '/404.html', statusCode: 404 });
  const server = createSiteServer();
  await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
  t.after(function () { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + '/')).status, 200);
  const redirect = await fetch(base + '/index.html', { redirect: 'manual' });
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('location'), '/');
  for (const url of ['/missing/nested/page', '/.git/config', '/node_modules/playwright/package.json', '/scripts/build.mjs']) {
    const response = await fetch(base + url);
    assert.equal(response.status, 404);
    assert.match(await response.text(), /That Page Was Not Found/);
  }
  assert.equal((await fetch(base + '/contact.html', { method: 'POST' })).status, 405);
});