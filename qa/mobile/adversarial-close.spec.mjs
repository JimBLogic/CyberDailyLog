/** Local-only fault injection against the compiled candidate. */
import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4173', scenario=process.env.CDL_QA_CLOSE_FIXTURE;
test('synthetic closure receipt is consistent across Simple / Advanced in EN and ES',async({page,context},info)=>{
 expect(info.project.use.baseURL).toBe(origin);
 const denied=[],errors=[];
 await context.route('**/*',route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==origin||!['GET','HEAD'].includes(req.method())||(u.pathname.startsWith('/api/')&&!['/api/dashboard','/api/longitudinal','/api/health'].includes(u.pathname))){
    denied.push({path:u.pathname,method:req.method()});return route.abort();
  }return route.continue();
 });
 page.on('pageerror',err=>errors.push(err.message));
 const count=scenario==='missing-archive'?2:3;
 const check=async()=>{
  const res=await page.request.get(origin+'/__fixture-check',{maxRedirects:0});
  expect(res.status()).toBe(200);const out=await res.json();
  expect(out).toMatchObject({synthetic:true,storedObjects:count,bytesUnchanged:true,blockedOutbound:0,fixtureScenario:scenario});return out;
 };
 const fixture=await check(),verified=scenario==='valid';
 const health=await page.request.get(origin+'/api/health',{maxRedirects:0});expect(health.ok()).toBe(true);
 const healthJson=await health.json();
 if(fixture.due){
  expect(healthJson.status).toBe(verified?'CURRENT':'DEGRADED');
  expect(healthJson.daily.coreComplete).toBe(verified);
  expect(healthJson.daily.receiptValid).toBe(verified||scenario==='invalid-counts');
  expect(healthJson.daily.archiveIntegrity).toBe(verified?'valid':scenario==='missing-archive'?'missing':'invalid');
 }
 const response=await page.goto('/?lang=en',{waitUntil:'networkidle'});expect(response?.status()).toBe(200);
 const notice=page.locator('.service-notice-dialog[open]');if(await notice.count())await notice.getByRole('button',{name:/^(Cerrar avisos|Close notices)$/}).click();
 if(await page.locator('html').getAttribute('data-theme')!==info.project.use.colorScheme)await page.locator('.theme-toggle').click();
 await expect(page.locator('html')).toHaveAttribute('data-theme',info.project.use.colorScheme);
 for(const language of ['en','es']){
  const es=language==='es';await page.getByRole('button',{name:es?'Español':'English',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('lang',language);
  const brief=page.locator('.native-first-brief');await expect(brief).toBeVisible();const close=brief.locator('[data-brief-close]');
  await expect(close).toHaveAttribute('data-brief-close',verified?'verified':'unverified');await expect(close).toHaveAttribute('data-brief-timing',verified?'on-time':'unknown');
  if(fixture.due)await expect(brief.locator('[data-brief-status]')).toHaveAttribute('data-brief-status',verified?'current':'pending');
  await expect(close).toContainText(verified?(es?'Verificado · en plazo':'Verified · within edition deadline'):(es?'Sin confirmar':'Unconfirmed'));
  await expect(brief.locator('[data-brief-comparison]')).toHaveAttribute('data-brief-comparison',verified&&fixture.due?'verified':'unavailable');
  const advanced=page.locator('details#native-advanced');if(!(await advanced.evaluate(el=>el.open)))await brief.getByRole('button',{name:es?'Abrir panel avanzado':'Open advanced panel'}).click();await expect(advanced).toHaveJSProperty('open',true);
  const panel=advanced.locator('.reliability-panel').last();await expect(panel).toBeVisible();await expect(panel).toContainText(verified?(es?'Archivo confirmado':'Archive confirmed'):(es?'Cierre pendiente':'Close pending'));
  const dateNode=advanced.locator('.native-calendar li').filter({has:page.locator('[aria-label^="'+fixture.targetDate+' ·"]')});
  if(verified)await expect(dateNode).toHaveAttribute('data-close-status','on-time');else expect(await dateNode.filter({has:page.locator('a')}).count()).toBe(0);
  const width=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));expect(width.scroll).toBeLessThanOrEqual(width.client+1);
  await info.attach('close-'+language,{body:JSON.stringify({scenario,language,target:fixture.targetDate,due:fixture.due,close:await close.getAttribute('data-brief-close'),timing:await close.getAttribute('data-brief-timing'),width}),contentType:'application/json'});
  await page.screenshot({path:info.outputPath('close-'+language+'.png')});
 }
 expect(denied).toEqual([]);expect(errors).toEqual([]);await check();
});
