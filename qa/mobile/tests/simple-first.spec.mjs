import { test, expect } from '@playwright/test';

// Published Site or an explicitly configured isolated local preview. Never asks the collector to run.
// A concurrent edition change is investigated as a data mismatch, not retried.
const siteHosts = new Set(['cyberdailylog.jimblogic.chatgpt.site', 'cyberdaily.jimblogic.chatgpt.site']);
const locales = {
  es: { home: /^(Triaje diario|Revisión diaria de vulnerabilidades)$/, language: 'Español', brief: 'Prioridades',
    advanced: 'Abrir panel avanzado', today: 'Hoy', sources: 'Fuentes', methodology: 'Método', engineering: 'Proyecto',
    exploited: 'Explotación reportada', ransomware: 'Vinculada a ransomware', triage: 'Triaje indicado por CISA' },
  en: { home: /^(Daily triage|Daily vulnerability review)$/, language: 'English', brief: 'Briefing',
    advanced: 'Open advanced panel', today: 'Today', sources: 'Sources', methodology: 'Methodology', engineering: 'Project',
    exploited: 'Exploitation reported', ransomware: 'Ransomware linked', triage: 'Triage indicated by CISA' },
};

async function sizeAudit(page, selector, label) {
  const size = await page.locator(selector).evaluateAll(elements => elements.map(el => {
    const rect = el.getBoundingClientRect();
    return { width: rect.width, height: rect.height, visible: el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility === 'visible' };
  }));
  expect(size.length, label + ': required controls exist').toBeGreaterThan(0);
  expect(size.filter(s => !s.visible || s.width < 43.99 || s.height < 43.99), label + ': actual target rectangles must be at least 44 CSS px (rounding tolerance)').toEqual([]);
}

async function layout(page, info, label) {
  await page.evaluate(() => document.fonts.ready);
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth, width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    brokenVisibleImages: [...document.images].filter(el => el.getClientRects().length > 0 && el.complete && el.naturalWidth === 0).length,
  }));
  expect(dimensions.viewport, label + ': expected viewport').toBe(info.project.use.viewport.width);
  expect(dimensions.scrollWidth, label + ': document must not overflow horizontally').toBeLessThanOrEqual(dimensions.width + 1);
  expect(dimensions.brokenVisibleImages, label + ': no broken visible images').toBe(0);
  await info.attach(label + '-layout', { body: JSON.stringify(dimensions), contentType: 'application/json' });
}

async function byKeyboard(page, control) {
  await control.focus();
  await expect(control).toBeFocused();
  await page.keyboard.press('Enter');
}

async function auditFlags(page, snapshot, locale, info) {
  const rows = page.locator('.vulnerability-row');
  const rendered = await rows.evaluateAll(elements => elements.map(row => {
    const outer = row.getBoundingClientRect();
    return {
      id: row.querySelector('.vulnerability-id')?.textContent?.trim(),
      flags: [...row.querySelectorAll('.vulnerability-flags .flag')].map(flag => {
        const r = flag.getBoundingClientRect();
        const style = getComputedStyle(flag);
        return {
          text: flag.textContent.trim(), neutral: flag.classList.contains('neutral'),
          visible: flag.getClientRects().length > 0 && style.display !== 'none' &&
            style.visibility === 'visible' && r.width > 0 && r.height > 0 &&
            r.left >= outer.left - 1 && r.right <= outer.right + 1 &&
            r.top >= outer.top - 1 && r.bottom <= outer.bottom + 1,
        };
      }),
    };
  }));
  const items = snapshot.vulnerabilities;
  const byId = new Map(items.map(item => [item.id, item]));
  expect(rendered.length, 'all saved sample rows are shown with no active filters').toBe(items.length);
  expect(new Set(rendered.map(row => row.id)).size, 'each visible CVE must occur once').toBe(rendered.length);
  const missingIds = rendered.filter(row => !byId.has(row.id)).length;
  expect(missingIds, 'rendered sample agrees with saved edition; investigate concurrent updates').toBe(0);
  if (!items.length) {
    await expect(page.locator('.empty-state')).toBeVisible();
    await info.attach('flags-' + locale, { body: JSON.stringify({ rows: 0, hidden: 0, unavailable: !snapshot.generatedAt }), contentType: 'application/json' });
    return;
  }
  const labels = locales[locale];
  let hidden = 0, missing = 0;
  let kev = 0, exploited = 0, ransomware = 0, deadline = 0, triage = 0, neutral = 0;
  for (const row of rendered) {
    hidden += row.flags.filter(flag => !flag.visible).length;
    const item = byId.get(row.id);
    // Compare the actual saved evidence, not a hard-coded CVE or today's expected count.
    // The test only checks presentation of defensive evidence labels.
    const shown = row.flags.filter(flag => flag.visible).map(flag => flag.text);
    const require = condition => { if (!condition) missing += 1; };
    if (item.cisaKev) { kev += 1; require(shown.some(x => /^KEV(?:\s*·|$)/.test(x))); }
    if (item.knownExploited) { exploited += 1; require(shown.includes(labels.exploited)); }
    if (item.knownRansomwareUse) { ransomware += 1; require(shown.includes(labels.ransomware)); }
    const due = typeof item.cisaDueDate === 'string' ? item.cisaDueDate.slice(0, 10) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(due) && Number.isFinite(Date.parse(due)) &&
        new Date(Date.parse(due)).toISOString().slice(0, 10) === due) {
      deadline += 1; require(shown.some(x => x.includes(due)));
    }
    if (item.triageRequired) { triage += 1; require(shown.includes(labels.triage)); }
    if (!item.cisaKev && !item.knownExploited && !item.knownRansomwareUse) {
      neutral += 1;
      require(row.flags.some(flag => flag.visible && flag.neutral));
    }
    require(shown.length > 0);
  }
  await info.attach('flags-' + locale, {
    body: JSON.stringify({ rows: rendered.length, kev, exploited, ransomware, deadline, triage, neutral, hidden, missing }),
    contentType: 'application/json',
  });
  expect(hidden, 'no present flags may be hidden or clipped').toBe(0);
  expect(missing, 'expected labels from saved evidence are visible').toBe(0);
}

test('published Simple-first workflow: bilingual, keyboard, touch and defensive evidence', async ({ page }, info) => {
  const errors = [], forbidden = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  // Guard first-party API requests from this browser journey. Only the already
  // published, read-only snapshot may be fetched automatically; no other API action.
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const base = new URL(info.project.use.baseURL);
    if (url.origin !== base.origin && !siteHosts.has(url.hostname)) return route.continue();
    if (request.method() !== 'GET' || url.pathname !== '/api/dashboard') {
      forbidden.push({ method: request.method(), path: url.pathname });
      return route.abort();
    }
    requests.push({ method: request.method(), path: url.pathname });
    return route.continue();
  });
  const response = await page.goto('/', { waitUntil: 'networkidle' });
  expect(response?.status()).toBe(200);
  expect(await page.evaluate(() => performance.getEntriesByType('navigation')[0]?.type)).toBe('navigate');
  const main = page.locator('#main-content');
  const brief = page.locator('.native-first-brief');
  const advanced = page.locator('details#native-advanced');
  const navigation = page.locator('.masthead nav');
  await expect(brief).toBeVisible();
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /width=device-width/);
  const touch = info.project.use.viewport.width <= 768;
  const touchPoints = await page.evaluate(() => navigator.maxTouchPoints);
  if (touch) expect(touchPoints, 'mobile profiles must emulate touch').toBeGreaterThan(0);
  else expect(touchPoints, 'desktop profiles use no touch emulation').toBe(0);

  const notice = page.locator('.service-notice-dialog[open]');
  if (await notice.count()) await notice.getByRole('button', { name: /^(Cerrar avisos|Close notices)$/ }).click();
  const skip = page.locator('.skip-link');
  // Exercise actual Tab navigation on a normal first view; the optional
  // service notice may have restored focus to main when dismissed.
  if (!(await main.evaluate(el => el === document.activeElement))) {
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
  } else {
    await byKeyboard(page, skip);
  }
  await expect(main).toBeFocused();

  const theme = info.project.use.colorScheme;
  if (await page.locator('html').getAttribute('data-theme') !== theme) {
    await byKeyboard(page, page.locator('.theme-toggle'));
  }
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  let snapshot;
  for (const locale of ['es', 'en']) {
    const t = locales[locale];
    const languageControl = page.getByRole('button', { name: t.language, exact: true });
    await byKeyboard(page, languageControl);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(languageControl).toHaveAttribute('aria-pressed', 'true');
    await expect(languageControl).toBeFocused();
    // Chromium can report the intermediate outline-offset on the first frame
    // of a locale update even under reduced motion (0px → -3px). Require
    // actual focus and pressed state throughout; allow 500ms for style settling.
    const readFocusStyle = () => languageControl.evaluate(el => {
      const style = getComputedStyle(el);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth), offset: parseFloat(style.outlineOffset), focused: el === document.activeElement, focusVisible: el.matches(':focus-visible') };
    });
    const firstStyle = await readFocusStyle();
    await expect.poll(async () => {
      const f = await readFocusStyle();
      return f.focused && f.focusVisible && f.style !== 'none' && f.width >= 2 && f.offset < 0;
    }, { timeout: 500, intervals: [20, 50, 100], message: 'keyboard focus must settle visibly inside the language group' }).toBe(true);
    const focusStyle = await readFocusStyle();
    await info.attach(locale + '-language-focus-style', { body: JSON.stringify({firstStyle,focusStyle}), contentType: 'application/json' });
    await expect(brief.getByRole('heading', { level: 1, name: t.home, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(brief.locator('[data-brief-status]')).toHaveAttribute('data-brief-status', /^(current|pending|stale|failed|unavailable)$/);
    await expect(brief.locator('[data-brief-close]')).toHaveAttribute('data-brief-close', /^(verified|unverified)$/);
    await expect(brief.locator('[data-brief-comparison]')).toHaveAttribute('data-brief-comparison', /^(verified|unavailable)$/);
    await expect(brief.locator('.native-first-legend')).toBeVisible();
    const timing = brief.locator('[data-brief-timing]');
    await expect(timing).toBeVisible();
    await expect(timing).toHaveAttribute('data-brief-timing', /^(on-time|late|unknown|other-policy|prior-policy)$/);
    if (await brief.locator('[data-brief-close]').getAttribute('data-brief-close') === 'unverified') {
      await expect(timing).toHaveAttribute('data-brief-timing', 'unknown');
    }
    await expect(page.locator('[data-source-attribution="true"]')).toBeVisible();
    await expect(advanced).toHaveJSProperty('open', false);
    await expect(advanced.locator('#native-evidence')).not.toBeVisible();
    if (!snapshot) {
      const saved = await page.request.get('/api/dashboard');
      expect(saved.ok()).toBe(true);
      snapshot = await saved.json();
      expect(snapshot.dataMode).toBe('sites-native');
      expect(Array.isArray(snapshot.vulnerabilities)).toBe(true);
    }
    await expect(brief.locator('.triage-queues button')).toHaveCount(snapshot.vulnerabilities.length ? 3 : 0);
    if (!snapshot.vulnerabilities.length) await expect(brief.getByRole('status')).toBeVisible();
    const opener = brief.getByRole('button', { name: t.advanced, exact: true });
    await sizeAudit(page, '.masthead .language-toggle button, .masthead .refresh-button, .masthead .theme-toggle, .masthead nav button, .masthead nav a', locale + ' header');
    await sizeAudit(page, '.native-first-brief .triage-queues button, .native-first-brief .native-first-links button, .native-first-brief .native-first-links a', locale + ' simple controls');
    await sizeAudit(page, '[aria-controls="native-advanced"]', locale + ' advanced opener');
    await sizeAudit(page, '.native-advanced-details > summary', locale + ' advanced disclosure');
    await layout(page, info, locale + '-simple');
    await byKeyboard(page, opener);
    await expect(advanced).toHaveJSProperty('open', true);
    await expect(advanced.locator(':scope > summary')).toBeFocused();
    await expect(advanced.locator('#native-evidence')).toBeVisible();
    await layout(page, info, locale + '-advanced');
    await byKeyboard(page, advanced.locator(':scope > summary'));
    await expect(advanced).toHaveJSProperty('open', false);

    await byKeyboard(page, navigation.getByRole('button', { name: t.brief, exact: true }).or(navigation.getByRole('link', { name: t.brief, exact: true })));
    await expect(page).toHaveURL(/#vulnerabilities$/);
    await expect(main).toBeFocused();
    const search = page.getByRole('searchbox');
    await expect(search).toHaveValue('');
    await sizeAudit(page, '.filter-bar .search-field input, .filter-bar .select-field select, .filter-bar .filter-toggle, .filter-bar .sort-group button', locale + ' filters');
    await auditFlags(page, snapshot, locale, info);
    await layout(page, info, locale + '-priorities');
    const first = page.locator('.vulnerability-row').first();
    if (await first.count()) {
      // Only a reversible local browser preference; the context is disposable.
      const watch = first.locator('.watch-button');
      await sizeAudit(page, '.vulnerability-row .watch-button, .vulnerability-row .vulnerability-main', locale + ' CVE controls');
      await expect(watch).toHaveAttribute('aria-pressed', 'false');
      try {
        if (touch) await watch.tap(); else await watch.click();
        await expect(watch).toHaveAttribute('aria-pressed', 'true');
      } finally {
        if (await watch.getAttribute('aria-pressed') === 'true') {
          if (touch) await watch.tap(); else await watch.click();
        }
      }
      await expect(watch).toHaveAttribute('aria-pressed', 'false');
      const detailId = (await first.locator('.vulnerability-id').textContent()).trim();
      const expectedDetail = snapshot.vulnerabilities.find(item => item.id === detailId);
      expect(expectedDetail, 'opened detail belongs to the saved sample').toBeTruthy();
      const detail = first.locator('.vulnerability-main');
      await byKeyboard(page, detail);
      const dialog = page.locator('dialog.detail-dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('heading', { level: 2 })).toBeVisible();
      const kevStatus = dialog.locator('.dialog-scoreline > div:last-child strong');
      if (expectedDetail.cisaKev) {
        await expect(kevStatus).toHaveText(locale === 'es' ? 'Sí · en esta edición' : 'Yes · in this edition');
      } else {
        const kevSource = snapshot.sourceHealth.filter(source => source.source === 'official_cisa_backup');
        const verified = kevSource.length === 1 && kevSource[0].status === 'healthy';
        await expect(kevStatus).toHaveText(verified
          ? (locale === 'es' ? 'No constaba en esta edición' : 'Not listed in this edition')
          : (locale === 'es' ? 'Sin verificar' : 'Unverified'));
      }
      await layout(page, info, locale + '-detail');
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
      await expect(detail).toBeFocused();
    }

    for (const [label, hash] of [[t.sources, 'sources'], [t.methodology, 'methodology'], [t.engineering, 'engineering']]) {
      await byKeyboard(page, navigation.getByRole('button', { name: label, exact: true }).or(navigation.getByRole('link', { name: label, exact: true })));
      await expect(page).toHaveURL(new RegExp('#' + hash + '$'));
      await expect(main).toBeFocused();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await layout(page, info, locale + '-' + hash);
    }
    await byKeyboard(page, navigation.getByRole('button', { name: t.today, exact: true }).or(navigation.getByRole('link', { name: t.today, exact: true })));
    await expect(brief).toBeVisible();
    await expect(advanced).toHaveJSProperty('open', false);
  }
  await info.attach('readonly-api-requests', { body: JSON.stringify({ allowed: requests, blocked: forbidden }), contentType: 'application/json' });
  expect(forbidden, 'the journey may never request any collector or write API').toEqual([]);
  expect(errors, 'uncaught browser errors').toEqual([]);
});
