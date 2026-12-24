import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PAGES, wanted, block, root } from '../tools/preload.mjs';

test('pages list exactly the files they import (run: node tools/preload.mjs)', () => {
  for (const page of PAGES) {
    const lines = wanted(page), html = fs.readFileSync(path.join(root, page), 'utf8');
    if (lines.length) assert.ok(html.includes(block(lines)), page + ' has an out-of-date preload list: run node tools/preload.mjs');
  }
});
