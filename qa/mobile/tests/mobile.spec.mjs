import { test, expect } from '@playwright/test';

// Each journey gets a fresh browser context with its own network evidence.
// Restrict the gate to first-party executable/style resources, not external links,
// provider responses or optional fonts. Never retry a failed initial navigation.
const assetEvidence = new WeakMap();
const siteHosts = new Set([
  'cyberdailylog.jimblogic.chatgpt.site',
  'cyberdaily.jimblogic.chatgpt.site',
]);
function criticalAsset(request) {
  const url = new URL(request.url());
  const type = request.resourceType();
  if (siteHosts.has(url.hostname) && ['script', 'stylesheet'].includes(type)) {
    return { type, path: url.pathname };
  }
  return null;
}

test.afterEach(async ({ page }, info) => {
  const evidence = assetEvidence.get(page);
  if (!evidence) return;
  await info.attach('first-party-assets', {
    body: JSON.stringify(evidence),
    contentType: 'application/json',
  });
  expect.soft(evidence.navigationType, 'first load must not be a reload').toBe('navigate');
  expect.soft(evidence.loaded.some(asset => asset.type === 'script'), 'a first-party script loaded').toBe(true);
  expect.soft(evidence.loaded.some(asset => asset.type === 'stylesheet'), 'a first-party stylesheet loaded').toBe(true);
  expect.soft(evidence.failed, 'first-party scripts/styles must load without failures').toEqual([]);
  assetEvidence.delete(page);
});

test('public mobile journey: layout, touch navigation, search, detail, recovery', async ({ page }, info) => {
  const errors = [];
  const evidence = { navigationType: null, loaded: [], failed: [] };
  assetEvidence.set(page, evidence);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    const asset = criticalAsset(response.request());
    if (!asset) return;
    const status = response.status();
    if (status >= 400) evidence.failed.push({ ...asset, status });
    else if (status < 300 || status === 304) evidence.loaded.push({ ...asset, status });
  });
  page.on('requestfailed', request => {
    const asset = criticalAsset(request);
    if (asset) evidence.failed.push({ ...asset, error: request.failure()?.errorText ?? 'network failure' });
  });
  const response = await page.goto('/', { waitUntil: 'networkidle' });
  expect(response.status()).toBe(200);
  evidence.navigationType = await page.evaluate(() => performance.getEntriesByType('navigation')[0]?.type ?? null);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const notice = page.locator('.service-notice-dialog[open]');
  if (await notice.count()) await notice.getByRole('button', { name: /^(Cerrar avisos|Close notices)$/ }).tap();
  await page.getByRole('button', { name: 'Español', exact: true }).tap();
  const theme = info.project.use.colorScheme;
  if (await page.locator('html').getAttribute('data-theme') !== theme) {
    await page.locator('.theme-toggle').tap();
  }
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /width=device-width/);
  expect(await page.evaluate(() => navigator.maxTouchPoints)).toBeGreaterThan(0);
  expect(await page.evaluate(() => innerWidth)).toBe(info.project.use.viewport.width);

  async function audit(label) {
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.evaluate(() => ({ width: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      brokenImages: [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src) }));
    await info.attach(`${label}-layout`, { body: JSON.stringify(layout), contentType: 'application/json' });
    await page.screenshot({ path: info.outputPath(`${label}.png`), fullPage: true });
    expect.soft(layout.scrollWidth, `${label}: page must not overflow horizontally`).toBeLessThanOrEqual(layout.width + 1);
    expect.soft(layout.brokenImages, `${label}: broken images`).toEqual([]);
  }
  await audit('home');
  await page.getByRole('navigation').getByRole('button', { name: 'Prioridades', exact: true }).or(page.locator('.masthead nav').getByRole('link', { name: 'Prioridades', exact: true })).tap();
  await expect(page).toHaveURL(/#vulnerabilities$/);
  const search = page.getByRole('searchbox');
  await expect(search).toBeVisible();
  const first = page.locator('.vulnerability-main').first();
  const name = await first.getAttribute('aria-label');
  const id = name.match(/CVE-\d{4}-\d+/)?.[0];
  expect(id, 'live feed must expose a searchable CVE').toBeTruthy();
  await search.fill(id);
  await expect(first).toHaveAttribute('aria-label', new RegExp(id));
  await first.tap();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(id);
  await audit('detail');
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).tap();
  await expect(dialog).not.toBeVisible();
  await audit('priorities');
  for (const [name, hash] of [['Fuentes','sources'], ['Método','methodology'], ['Proyecto','engineering']]) {
    await page.getByRole('navigation').getByRole('button', { name, exact: true }).or(page.locator('.masthead nav').getByRole('link', { name, exact: true })).tap();
    await expect(page).toHaveURL(new RegExp(`#${hash}$`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await audit(hash);
  }
  // The published dashboard is Sites-native, not the historical Actions view.
  // Read only the saved dashboard; never call the collection endpoint here.
  const saved = await page.request.get('/api/dashboard');
  expect(saved.ok()).toBe(true);
  const snapshot = await saved.json();
  expect(snapshot.dataMode).toBe('sites-native');
  const daily = snapshot.nativeDaily;
  expect(daily, 'native daily evidence is required for this journey').toBeTruthy();
  const attempts = daily.attempts;
  expect(Array.isArray(attempts)).toBe(true);
  const published = attempts.filter(row => row.outcome === 'published');
  if (daily.coreComplete && daily.publicationId) {
    expect(published, 'complete edition must have one matching published attempt').toHaveLength(1);
    expect(published[0].publication_id).toBe(daily.publicationId);
    expect(published[0].finished_at).toBe(daily.publishedAt);
  }
  const panel = page.locator('.reliability-panel').filter({ has: page.getByRole('heading', { name: 'Cierre diario en Sites', exact: true }) });
  await expect(panel).toBeVisible();
  const recovery = panel.locator('summary').filter({ hasText: 'Intentos y recuperación observados' });
  await expect(recovery).toBeVisible();
  await recovery.tap();
  const region = panel.getByRole('region', { name: 'Intentos diarios en Sites' });
  await expect(region).toBeVisible();
  await expect(region.locator('thead th')).toHaveText(['run_id','trigger','started_at','finished_at','outcome','recovered_from','publication_id']);
  await expect(region).toHaveAttribute('tabindex', '0');
  await expect(region.locator('caption')).toHaveText(daily.publicationId ?? daily.date);
  await expect(region.locator('tbody tr')).toHaveCount(attempts.length);
  for (const [index, row] of attempts.entries()) {
    await expect(region.locator('tbody tr').nth(index).locator('th,td')).toHaveText([
      row.run_id, row.trigger, row.started_at, row.finished_at, row.outcome,
      row.recovered_from ?? '—', row.publication_id ?? '—',
    ]);
  }
  await audit('recovery-es');
  await page.getByRole('button', { name: 'English', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Sites daily close', exact: true })).toBeVisible();
  const english = page.getByRole('region', { name: 'Sites daily attempts' });
  // Switching language may preserve or reset the native details disclosure.
  if (!(await english.isVisible())) {
    await page.locator('summary').filter({ hasText: 'Observed attempts and recovery' }).tap();
  }
  await expect(english).toBeVisible();
  await expect(english.locator('caption')).toHaveText(daily.publicationId ?? daily.date);
  await expect(english.locator('tbody tr')).toHaveCount(attempts.length);
  await audit('recovery-en');
  expect(errors, 'uncaught application errors').toEqual([]);
});
