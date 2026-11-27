import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const siteRoot = fileURLToPath(new URL('../', import.meta.url));

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function isPublicFile(file) {
  return /^[\w-]+\.html$/.test(file)
    || ['robots.txt', 'sitemap.xml', 'staticwebapp.config.json'].includes(file)
    || /^(assets\/images|css|js)\/[\w./-]+$/.test(file);
}

export function createSiteServer() {
  return createServer(async function (request, response) {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }

    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/index.html') {
      response.writeHead(301, { Location: '/' });
      response.end();
      return;
    }

    let file = '404.html';
    let status = 404;
    try {
      const requested = decodeURIComponent(url.pathname).replace(/^\//, '') || 'index.html';
      const resolved = path.resolve(siteRoot, requested);
      if (isPublicFile(requested) && resolved.startsWith(siteRoot) && !requested.split('/').some(part => part.startsWith('.'))) {
        file = requested;
        status = 200;
      }
    } catch {
      // Malformed URL encoding receives the same public 404 response.
    }

    let body;
    try {
      body = await readFile(path.join(siteRoot, file));
    } catch {
      file = '404.html';
      status = 404;
      body = await readFile(path.join(siteRoot, file));
    }

    response.writeHead(status, { 'Content-Type': contentTypes[path.extname(file)] || 'application/octet-stream' });
    response.end(request.method === 'HEAD' ? undefined : body);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  const server = createSiteServer();
  server.listen(port, '127.0.0.1', function () {
    console.log(`Website preview: http://127.0.0.1:${port}`);
  });
}