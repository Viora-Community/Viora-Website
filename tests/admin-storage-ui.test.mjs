import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('every admin navigation item has a matching dashboard view', async () => {
  const html = await readFile(new URL('../admin/index.html', import.meta.url), 'utf8');
  const nav = [...html.matchAll(/<button[^>]*data-view="([^"]+)"/g)].map(match => match[1]);
  assert.ok(nav.length >= 12);
  for (const view of nav) assert.match(html, new RegExp('id="view-' + view + '"'), 'missing view for ' + view);
  assert.equal(new Set(nav).size, nav.length, 'navigation keys are unique');
});

test('Backblaze inventory controls call real protected backend endpoints', async () => {
  const html = await readFile(new URL('../admin/index.html', import.meta.url), 'utf8');
  const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]).join('\n');
  for (const id of ['storage-refresh','storage-list-refresh','storage-search','storage-delete-selected','storage-delete-categories','storage-delete-all','storage-confirm-delete','storage-prev','storage-next']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing storage control ' + id);
  }
  for (const route of ['/api/admin/storage/summary','/api/admin/storage/objects','/api/admin/storage/preview','/api/admin/storage/delete']) {
    assert.ok(script.includes(route), 'missing backend call ' + route);
  }
  assert.match(script, /if\(name==='storage'\)loadStorage\(\)/);
  assert.match(script, /secondConfirm:true/);
  assert.match(script, /DELETE ALL VIORA STORAGE/);
  assert.match(script, /DELETE SELECTED VIORA OBJECTS/);
  assert.match(script, /DELETE SELECTED VIORA CATEGORIES/);
  assert.ok(html.includes('id="storage-delete-categories"'));
});

test('bulk deletion preview displays a complete object-key manifest and two confirmations', async () => {
  const html = await readFile(new URL('../admin/index.html', import.meta.url), 'utf8');
  const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]).join('\n');
  assert.ok(html.includes('id="storage-key-manifest"'));
  assert.ok(html.includes('id="storage-second-confirm"'));
  assert.match(script, /preview\.objectKeys/);
  assert.match(script, /input\.value!==input\.dataset\.required/);
  assert.match(script, /!check\.checked/);
  assert.match(script, /Enter the exact phrase and complete the second confirmation/);
});

test('Storage & Backups shows the Tigris fallback and names the active fallback provider', async () => {
  const html = await readFile(new URL('../admin/index.html', import.meta.url), 'utf8');
  const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]).join('\n');
  assert.match(html, /Live tests against Backblaze and Tigris/);
  assert.match(script, /f\.fallback/);
  assert.match(script, /L\.bucketAccess/);
});

test('the read-only Tigris bucket view calls its protected backend route', async () => {
  const html = await readFile(new URL('../admin/index.html', import.meta.url), 'utf8');
  const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]).join('\n');
  for (const id of ['tigris-card', 'tigris-prefix', 'tigris-search', 'tigris-first', 'tigris-next', 'tigris-objects']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing Tigris control ' + id);
  }
  assert.match(script, /\/api\/admin\/storage\/tigris/);
  assert.match(script, /if\(!d\.configured\)/);
  assert.match(script, /read-only view/);
  assert.match(html, /Storage management/);
  assert.match(script, /Copy existing data to the fallback/);
  assert.ok(!script.includes('Copy existing data to the secondary'), 'seeding names the fallback, not one provider');
  assert.match(script, /Fix the failed check below/);
  assert.match(html, /Saving to Tigris/);
  for (const id of ['tigris-save-state', 'tigris-saves']) assert.ok(html.includes('id="' + id + '"'), 'missing Tigris save log ' + id);
  assert.match(script, /renderTigrisSaves/);
  assert.match(script, /recent=saves\?\.recent/);
  assert.match(script, /saved during a Backblaze outage/);
  assert.match(script, /Failover is off, so Tigris is not receiving saves/);
  assert.match(script, /saves\.lastSuccess/);
  assert.match(script, /first copy/);
  assert.match(html, /resets when the auth server restarts/);
  assert.ok(!html.includes('TIGRIS_SECRET_ACCESS_KEY'), 'the page never names the Tigris secret variable');
});

test('storage UI labels protected data and does not expose provider credentials', async () => {
  const html = await readFile(new URL('../admin/index.html', import.meta.url), 'utf8');
  assert.match(html, /user accounts and authentication records/i);
  assert.match(html, /administrator audit records/);
  assert.match(html, /unclassified or unrelated bucket objects/);
  assert.ok(!html.includes('B2_APP_KEY'));
  assert.ok(!html.includes('B2_KEY_ID'));
});

test('admin stylesheet uses the premium dark violet palette rather than the old light green override', async () => {
  const css = await readFile(new URL('../admin/admin.css', import.meta.url), 'utf8');
  assert.match(css, /color-scheme:dark/);
  assert.match(css, /--bg:#090714/);
  assert.match(css, /--violet:#a58aff/);
  assert.doesNotMatch(css, /--bg:#eef3f0/);
  assert.match(css, /\.storage-modal/);
});

test('analytics does not render a disabled fake date-range dropdown', async () => {
  const html = await readFile(new URL('../admin/index.html', import.meta.url), 'utf8');
  const start = html.indexOf('id="view-analytics"');
  const end = html.indexOf('</section>', start);
  assert.notEqual(start, -1);
  assert.doesNotMatch(html.slice(start, end), /<select[^>]*disabled/);
});

test('admin user management exposes server-backed account filters and audit search', async () => {
  const html = await readFile(new URL('../admin/index.html', import.meta.url), 'utf8');
  for (const id of ['user-status-filter','user-plan-filter','user-role-filter','user-provider-filter','user-clear-filters','activity-search','activity-clear-search']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing admin control ' + id);
  }
  assert.ok(html.includes("status:$('#user-status-filter').value"));
  assert.ok(html.includes("plan:$('#user-plan-filter').value"));
  assert.ok(html.includes("provider:$('#user-provider-filter').value"));
  assert.ok(html.includes('function filterActivity()'));
  assert.ok(html.includes('activityEvents.filter('));
});
