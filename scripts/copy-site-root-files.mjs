import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

const outputDirectory = resolve('dist/apertureofyou/browser');

for (const file of ['_redirects', 'robots.txt', 'sitemap.xml']) {
  copyFileSync(resolve('public', file), resolve(outputDirectory, file));
}
