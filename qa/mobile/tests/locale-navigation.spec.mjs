import { test, expect } from '@playwright/test';

const origin = 'http://127.0.0.1:4173';
const languageKey = 'cyberdailylog-language';
const names = {
  en: { language: 'English', overview: 'Today', vulnerabilities: 'Briefing', sources: 'Sources', methodology: 'Methodology', engineering: 'Project', clear: 'Clear local preferences'},
  es: { language: 'Español', overview: 'Hoy', vulnerabilities: 'Prioridades', sources: 'Fuentes', methodology: 'Método', engineering: 'Proyecto', clear: 'Borrar preferencias locales'},
};
const nav = page => page.locator('.masthead nav');
const navLink = (page, locale, view) => nav(page).getByRole('link', { name: names[locale][view], exact: true });
const selectLanguage = (page, lang) => page.getByRole('button', { name: names[lang].language, exact: true });
async function dismiss(page) {
  const notice = page.locator('.service-notice-dialog[open]');
  if (await notice.count()) await notice.getByRole('button', { name: /^(Cerrar avisos|Close notices)$/ }).click();
}
async function confirm(page, locale, view, sample = null) {
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  await expect(page).toHaveTitle(locale === 'es'
    ? 'CyberDailyLog — Inteligencia Blue Team diaria'
    : 'CyberDailyLog — Daily Blue Team intelligence');
  await expect(selectLanguage(page, locale)).toHaveAttribute('aria-pressed', 'true');
  await expect(navLink(page, locale, view)).toHaveAttribute('aria-current', 'page');
  await expect(nav(page).locator('[aria-current="page"]')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  if (view === 'overview') await expect(page.locator('.native-first-brief h1')).toHaveText(locale === 'es'
    ? 'Revisión diaria de vulnerabilidades'
    : 'Daily vulnerability review');
  expect(new URL(page.url()).searchParams.get('lang')).toBe(locale);
  if (sample !== null) expect(new URL(page.url()).searchParams.get('example')).toBe(sample);
}
async function layout(page, info, label) {
  await page.evaluate(() => document.fonts.ready);
  const dimensions = await page.evaluate(() => ({
    viewport: innerWidth, width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
    overflow: Array.from(document.querySelectorAll('body *')).flatMap(el => {
      const box = el.getBoundingClientRect();
      return box.right > document.documentElement.clientWidth + 1 && box.width > 0
        ? [{tag: el.tagName, className: el.getAttribute('class'), right: Math.round(box.right)}] : [];
    }).slice(0, 20),
  }));
  await info.attach(label + '-layout', { body: JSON.stringify(dimensions), contentType: 'application/json' });
  expect(dimensions.viewport, label + ': emulated width').toBe(info.project.use.viewport.width);
  expect(dimensions.scroll, label + ': page reflow').toBeLessThanOrEqual(dimensions.width + 1);
}

const violationsByContext = new WeakMap();
async function guard(context) {
  // No external requests or collection, even on a newly opened tab.
  const violations = [];
  violationsByContext.set(context, violations);
  await context.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin || !['GET', 'HEAD'].includes(req.method()) ||
        (url.pathname.startsWith('/api/') && url.pathname !== '/api/dashboard')) {
      violations.push({ origin: url.origin, path: url.pathname, method: req.method() });
      return route.abort();
    }
    return route.continue();
  });
}

test.beforeEach(async ({ context }, info) => {
  expect(info.project.use.baseURL).toBe(origin);
  await guard(context);
});
test.afterEach(async ({ context }) => {
  expect(violationsByContext.get(context), 'only permitted loopback read-only requests').toEqual([]);
});

test('English first; bilingual queries, keyboard, history, links and layout', async ({page, context, browser}, info) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const result = await page.goto('/?example=keep#methodology', { waitUntil: 'networkidle' });
  expect(result?.ok()).toBe(true);
  await dismiss(page);
  await confirm(page, 'en', 'methodology', 'keep');
  expect(new URL(page.url()).hash).toBe('#methodology');
  expect(await page.evaluate(key=>localStorage.getItem(key), languageKey)).toBeNull();
  const theme = info.project.use.colorScheme;
  if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await layout(page, info, 'en-methodology');
  if (info.project.use.viewport.width <= 680) {
    const order = await page.evaluate(() => ({
      nav: document.querySelector('.masthead nav').getBoundingClientRect().bottom,
      controls: document.querySelector('.masthead-meta').getBoundingClientRect().top,
    }));
    expect(order.nav).toBeLessThanOrEqual(order.controls + 1);
  }
  const skip = page.locator('.skip-link');
  // A dismissed notice may intentionally restore focus to main. Otherwise
  // exercise the natural first Tab from the initial document.
  if (await page.evaluate(() => document.activeElement === document.body)) await page.keyboard.press('Tab');
  else await skip.focus();
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  expect(new URL(page.url()).hash).toBe('#methodology');

  const source = navLink(page, 'en', 'sources');
  const reference = new URL(await source.getAttribute('href'), origin);
  expect(reference.searchParams.get('example')).toBe('keep');
  expect(reference.searchParams.get('lang')).toBe('en');
  expect(reference.hash).toBe('#sources');

  // Native anchor behaviour is important for keyboard and opening a second tab.
  if (!info.project.use.isMobile) {
    const popupPromise = context.waitForEvent('page');
    await source.click({ modifiers: ['Control'] });
    const extra = await popupPromise;
    await extra.waitForLoadState('domcontentloaded');
    await dismiss(extra);
    await confirm(extra, 'en', 'sources', 'keep');
    expect(new URL(page.url()).hash).toBe('#methodology');
    await extra.close();
  }
  await source.focus();
  await expect(source).toBeFocused();
  await page.keyboard.press('Enter');
  await confirm(page, 'en', 'sources', 'keep');
  await expect(page.locator('#main-content')).toBeFocused();

  // Read only the saved synthetic dashboard; verify the excluded source's
  // presentation when the fixture actually contains that source record.
  const snapshotResponse = await page.request.get(origin + '/api/dashboard');
  expect(snapshotResponse.ok()).toBe(true);
  const snapshot = await snapshotResponse.json();
  const excludedGhsa = snapshot.sourceHealth.some(source => source.source === 'github_advisories' &&
    source.error === 'Not collected in the Sites-native phase');
  await info.attach('excluded-ghsa-source', {body: JSON.stringify({fixtureIncludesExcludedSource: excludedGhsa}), contentType: 'application/json'});
  if (excludedGhsa) await expect(page.locator('.source-table')).toContainText('GitHub Advisories · outside independent collection scope');

  await selectLanguage(page, 'es').focus();
  await page.keyboard.press('Enter');
  await confirm(page, 'es', 'sources', 'keep');
  if (excludedGhsa) await expect(page.locator('.source-table')).toContainText('GitHub Advisories · fuera del alcance independiente');
  expect(await page.evaluate(key=>localStorage.getItem(key), languageKey)).toBe('es');
  expect(new URL(page.url()).hash).toBe('#sources');
  await layout(page, info, 'es-sources');
  await navLink(page, 'es', 'overview').click();
  await confirm(page, 'es', 'overview', 'keep');
  expect(new URL(page.url()).hash).toBe('');
  await page.goBack();
  await confirm(page, 'es', 'sources', 'keep');
  await page.goBack();
  await confirm(page, 'en', 'sources', 'keep');
  await page.goBack();
  await confirm(page, 'en', 'methodology', 'keep');
  await page.goForward();
  await confirm(page, 'en', 'sources', 'keep');
  await page.goForward();
  await confirm(page, 'es', 'sources', 'keep');
  await page.goForward();
  await confirm(page, 'es', 'overview', 'keep');
  expect(errors).toEqual([]);

  const share = page.url();
  const isolated = await browser.newContext({ viewport: info.project.use.viewport, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, serviceWorkers: 'block' });
  await guard(isolated);
  const copy = await isolated.newPage();
  await copy.goto(share);
  await dismiss(copy);
  await confirm(copy, 'es', 'overview', 'keep');
  expect(await copy.evaluate(key=>localStorage.getItem(key), languageKey)).toBeNull();
  expect(violationsByContext.get(isolated), 'isolated share opens only local read-only requests').toEqual([]);
  await isolated.close();

  const historyLength = await page.evaluate(() => history.length);
  await page.getByRole('button', { name: names.es.clear, exact: true }).click();
  await confirm(page, 'en', 'overview', 'keep');
  expect(await page.evaluate(key=>localStorage.getItem(key), languageKey)).toBeNull();
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('direct language overrides storage; invalid and duplicate queries use safe fallback', async ({page}, info) => {
  await page.addInitScript(key => {
    if (!sessionStorage.getItem('qa-seeded')) {
      sessionStorage.setItem('qa-seeded','true');
      localStorage.setItem(key, 'es');
    }
  }, languageKey);
  await page.goto('/?lang=en&example=keep#engineering');
  await dismiss(page);
  await confirm(page, 'en', 'engineering', 'keep');
  expect(await page.evaluate(key=>localStorage.getItem(key), languageKey)).toBe('es');
  await page.goto('/?lang=invalid&example=keep#methodology');
  await dismiss(page);
  await confirm(page, 'es', 'methodology', 'keep');
  await page.goto('/?lang=en&lang=es&example=keep#sources');
  await dismiss(page);
  await confirm(page, 'es', 'sources', 'keep');
  expect(new URL(page.url()).searchParams.getAll('lang')).toEqual(['es']);
  await page.goto('/?lang=en#not-a-real-section');
  await dismiss(page);
  await confirm(page, 'en', 'overview');
  await layout(page, info, 'invalid-section');
});

test('storage unavailable: selecting language and theme remains usable', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('test: storage unavailable'); } });
  });
  await page.goto('/?lang=es#engineering');
  await dismiss(page);
  await confirm(page, 'es', 'engineering');
  await selectLanguage(page, 'en').click();
  await confirm(page, 'en', 'engineering');
  await navLink(page, 'en', 'overview').click();
  await confirm(page, 'en', 'overview');
  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});


test('privacy route stays bilingual, with language-specific navigation and no remote requests', async ({page}, info) => {
  await page.goto('/?lang=en');
  await dismiss(page);
  await confirm(page, 'en', 'overview');
  await page.locator('.dashboard-footer-actions').getByRole('link', { name: 'Privacy and local storage', exact: true }).click();
  await expect(page.locator('.privacy-shell')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/privacidad');
  expect(new URL(page.url()).searchParams.get('lang')).toBe('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.privacy-intro h1')).toHaveText('Privacy and local storage');

  const privacyHeader = page.locator('.privacy-header');
  const spanish = privacyHeader.getByRole('link', { name: 'Español', exact: true })
    .or(privacyHeader.getByRole('button', { name: 'Español', exact: true }));
  await spanish.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  expect(new URL(page.url()).searchParams.get('lang')).toBe('es');
  await expect(page.locator('.privacy-intro h1')).toHaveText('Privacidad y almacenamiento local');
  await expect(page.locator('.privacy-language[lang="es"]')).toContainText('no se muestra un banner o panel de consentimiento');
  await expect(page.locator('.privacy-language[lang="en"]')).toContainText('no misleading consent banner or panel');
  await expect(page.locator('.privacy-language[lang="es"]')).toContainText('recuentos de visitantes únicos');
  await expect(page.locator('.privacy-language[lang="en"]')).toContainText('unique-visitor and page-view');
  await expect(page.locator('.privacy-language[lang="es"]')).toContainText(languageKey);
  await expect(page.locator('.privacy-language[lang="en"]')).toContainText(languageKey);

  const theme = info.project.use.colorScheme;
  if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await layout(page, info, 'privacy-es');
  await page.locator('.privacy-clear-control button').click();
  await expect(page.locator('.privacy-clear-control [role="status"]')).toContainText(/borradas|cleared/i);
  expect(await page.evaluate(key=>localStorage.getItem(key), languageKey)).toBeNull();
  expect(new URL(page.url()).searchParams.get('lang')).toBe('es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  const back = privacyHeader.getByRole('link', { name: /CyberDailyLog/ });
  const href = new URL(await back.getAttribute('href'), origin);
  expect(href.pathname).toBe('/');
  expect(href.searchParams.get('lang')).toBe('es');
  await back.click();
  await dismiss(page);
  await confirm(page, 'es', 'overview');
  await page.goBack();
  await expect(page.locator('.privacy-shell')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('lang')).toBe('es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.goForward();
  await confirm(page, 'es', 'overview');
});
