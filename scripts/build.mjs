import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { siteRoot } from './serve.mjs';

const publicFiles = [
  'index.html', 'services.html', 'claude-practice.html', 'about.html', 'work.html',
  'contact.html', 'resources.html', 'missionreach-case-study.html',
  'nonprofit-ai-readiness-checklist.html', 'nonprofit-ai-acceptable-use-policy.html',
  'privacy.html', '404.html', 'robots.txt', 'sitemap.xml', 'staticwebapp.config.json'
];
const output = path.join(siteRoot, 'dist');
await rm(output, { recursive: true, force: true });
await mkdir(output);

for (const file of [...publicFiles, 'assets', 'css', 'js']) {
  await cp(path.join(siteRoot, file), path.join(output, file), {
    recursive: true,
    filter: function (source) { return path.basename(source) !== '.DS_Store'; }
  });
}

console.log('Prepared public-only Azure deployment artifact in dist.');