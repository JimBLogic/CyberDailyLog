import { test, expect } from '@playwright/test';

const origin = 'http://127.0.0.1:4173';
const dashboardModule = /^\/assets\/dashboard-[A-Za-z0-9_-]+\.js$/;
const names = {
  en: { language: 'English', methodology: 'Methodology', sources: 'Sources', reload: 'Reload page' },
  es: { language: 'Español', methodology: 'Método', sources: 'Fuentes', reload: 'Recargar página' },
};
const recovery = page => page.locator('#cdl-client-load-recovery');
const nav = (page, locale, view) => page.locator('.masthead nav').getByRole('link', {name:names[locale][view], exact:true});

async function guard(context, state) {
  // Routing disables browser cache; this is an isolated failed response, not an
  // alteration of the persisted synthetic edition or of any real platform asset.
  await context.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin || !['GET','HEAD'].includes(req.method()) ||
       (url.pathname.startsWith('/api/') && url.pathname !== '/api/dashboard')) {
      state.violations.push({url:req.url(),method:req.method()});
      return route.abort();
    }
    if (state.blockedModule && req.url() === state.blockedModule) {
      state.blockedCount++;
      return route.abort();
    }
    return route.continue();
  });
}

async function dismiss(page) {
  const notice = page.locator('.service-notice-dialog[open]');
  if (await notice.count()) await notice.getByRole('button', {name:/^(Cerrar avisos|Close notices)$/}).click();
}

async function ready(page, locale, view) {
  await expect(page.locator('html')).toHaveAttribute('lang',locale);
  await expect(nav(page,locale,view)).toHaveAttribute('aria-current','page');
  await expect(recovery(page)).toBeHidden();
}

for (const locale of ['en','es']) {
  test(`isolated dashboard-module failure and explicit recovery (${locale})`, async ({page,context,browser}, info) => {
    expect(info.project.use.baseURL).toBe(origin);
    const theme = info.project.use.colorScheme;
    const target = origin + '/?lang=' + locale + '&example=retained#methodology';
    const normal = {violations: [], blockedModule:null, blockedCount:0};
    await guard(context,normal);
    await context.addInitScript(theme=>localStorage.setItem('cyberdailylog-theme',theme),theme);
    const discovered = new Set();
    page.on('response',response=>{
      const u = new URL(response.url());
      if (u.origin===origin && dashboardModule.test(u.pathname) && response.ok()) discovered.add(response.url());
    });
    const good = await page.goto(target,{waitUntil:'networkidle'});
    expect(good?.ok()).toBe(true);
    await dismiss(page);
    await ready(page,locale,'methodology');
    await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
    expect([...discovered],'one exact hashed dashboard module actually loaded').toHaveLength(1);
    const [moduleUrl] = discovered;
    // Confirm an interactive link worked, not just the server-rendered page.
    await nav(page,locale,'sources').click();
    await ready(page,locale,'sources');
    expect(normal.violations).toEqual([]);

    const isolated = await browser.newContext({
      viewport:info.project.use.viewport, isMobile:info.project.use.isMobile,
      hasTouch:info.project.use.hasTouch, colorScheme:theme, serviceWorkers:'block',
      reducedMotion:'reduce',
    });
    const failure = {violations:[], blockedModule:moduleUrl, blockedCount:0};
    await guard(isolated,failure);
    await isolated.addInitScript(theme=>localStorage.setItem('cyberdailylog-theme',theme),theme);
    const fault = await isolated.newPage();
    let documentRequests = 0;
    fault.on('request',req=>{
      if (req.isNavigationRequest() && req.resourceType()==='document' && req.frame()===fault.mainFrame()) documentRequests++;
    });
    try {
      const first = await fault.goto(target,{waitUntil:'networkidle'});
      expect(first?.ok()).toBe(true);
      await expect(recovery(fault)).toBeVisible();
      await expect(recovery(fault)).toHaveAttribute('role','alert');
      const reload = recovery(fault).getByRole('button',{name:names[locale].reload,exact:true});
      await expect(reload).toBeVisible();
      expect(failure.blockedCount,'intentional failure occurred').toBeGreaterThan(0);
      expect(fault.url()).toBe(target);
      await expect(fault.locator('html')).toHaveAttribute('data-theme',theme);
      const dimensions=await fault.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
      expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width+1);
      const rect=await reload.boundingBox();
      expect(rect?.height,'manual reload control target height').toBeGreaterThanOrEqual(44);
      expect(rect?.width,'manual reload control target width').toBeGreaterThanOrEqual(44);
      const localKeys=await fault.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)])));
      expect(localKeys).toEqual({'cyberdailylog-theme':theme});
      const sessionKeys=await fault.evaluate(()=>Object.keys(sessionStorage));
      expect(sessionKeys.filter(key=>key!=='__vinext_rsc_initial_reload__')).toEqual([]);

      // Bounded observation after the failure: prove there was no automatic
      // document reload before the user chooses the manual control.
      await fault.waitForTimeout(3000);
      expect(documentRequests).toBe(1);
      expect(fault.url()).toBe(target);
      await expect(recovery(fault)).toBeVisible();
      await fault.screenshot({path:info.outputPath('failed-module.png'),fullPage:true});
      const abortedBefore=failure.blockedCount;
      failure.blockedModule=null;
      await reload.focus();
      await expect(reload).toBeFocused();
      await fault.keyboard.press('Enter');
      await ready(fault,locale,'methodology');
      expect(fault.url()).toBe(target);
      expect(documentRequests,'only one intentional reload').toBe(2);
      expect(failure.blockedCount).toBe(abortedBefore);
      await nav(fault,locale,'sources').click();
      await ready(fault,locale,'sources');
      expect(new URL(fault.url()).searchParams.get('example')).toBe('retained');
      expect(failure.violations).toEqual([]);
      await info.attach('module-recovery', {body:JSON.stringify({
        exactModulePath:new URL(moduleUrl).pathname, locale, theme, intentionallyAborted:abortedBefore,
        observedDocumentNavigations:documentRequests, unexpectedRequests:failure.violations.length,
        localStorageKeys:Object.keys(localKeys), sessionStorageKeys:sessionKeys,
      }),contentType:'application/json'});
    } finally { await isolated.close(); }
  });
}
