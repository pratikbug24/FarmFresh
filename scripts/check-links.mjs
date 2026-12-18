#!/usr/bin/env node
/**
 * Fails CI when an HTML file references a local file that does not exist.
 *
 * This guards against the class of bug where an asset path is mistyped and the
 * browser silently 404s it (for example `assets/` vs `assest/`), which leaves
 * pages without their shared navbar or styles.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Legacy pages with their own obsolete markup, kept out until they are
// migrated to the shared UI (see pages/cart.html and pages/contect.html).
const IGNORED = new Set(['pages/cart.html', 'pages/contect.html']);

// href/src="..." values. Anything with a scheme (http:, mailto:, tel:, data:,
// javascript:), a protocol-relative //cdn or an in-page #anchor is external.
const ATTR = /(?:href|src)\s*=\s*["']([^"']+)["']/gi;
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const problems = [];
for (const file of walk(ROOT)) {
  const rel = relative(ROOT, file).split(sep).join('/');
  if (IGNORED.has(rel)) continue;

  const html = readFileSync(file, 'utf8');
  for (const [, rawValue] of html.matchAll(ATTR)) {
    const raw = rawValue.trim();
    if (!raw || EXTERNAL.test(raw)) continue;

    const path = raw.split('#')[0].split('?')[0];
    if (!path) continue;

    const target = path.startsWith('/')
      ? resolve(ROOT, '.' + path)
      : resolve(dirname(file), path);

    if (!existsSync(target)) problems.push(`${rel} -> ${raw}`);
  }
}

if (problems.length) {
  console.error(`Broken local references (${problems.length}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

console.log('All local HTML references resolve.');
