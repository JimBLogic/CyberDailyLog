/** Optional saved-public-sample replay, local client-state only, no collection. */
import {test, expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const origin='http://127.0.0.1:4173';
const snapshotPath=process.env.CDL_QA_SAVED_SNAPSHOT;
const expectedHash=process.env.CDL_QA_SAVED_SNAPSHOT_SHA256;
function decimal(n,language){return new Intl.NumberFormat(language==='es'?'es-ES':'en-GB',{minimumFractionDigits:1,maximumFractionDigits:1}).format(n);}
function compact(s){return s.replace(/\s/gu,'');}
function percent(n,language){return new Intl.NumberFormat(language==='es'?'es-ES':'en-US',{style:'percent',maximumSignificantDigits:7}).format(n);}
test('all rows from an explicitly saved public native sample render separate source values and local filters',async({page,context},info)=>{
  expect(info.project.use.baseURL).toBe(origin);
  expect(snapshotPath,'explicit local saved public response').toBeTruthy();
  expect(expectedHash).toMatch(/^[a-f0-9]{64}$/);
  const bytes=readFileSync(snapshotPath);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(expectedHash);
  const snapshot=JSON.parse(bytes.toString('utf8')), rows=snapshot.vulnerabilities;
  expect(snapshot.dataMode).toBe('sites-native');expect(rows.length).toBeGreaterThan(0);expect(rows.length).toBeLessThanOrEqual(160);
  expect(new Set(rows.map(r=>r.id)).size).toBe(rows.length);
  expect(snapshot.sourceHealth.some(s=>s.source==='official_cisa_backup'&&s.status==='healthy')).toBe(true);
  const pair=rows.find(r=>r.cvssScore!==null&&r.priorityScore!==r.cvssScore);
  expect(pair,'capture must exercise different priorities/CVSS').toBeTruthy();
  const unknown=rows.find(r=>r.cvssScore===null);
  expect(unknown,'capture must exercise missing CVSS').toBeTruthy();
  const errors=[], denied=[], httpErrors=[];
  let replay=false;
  await context.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin||!['GET','HEAD'].includes(req.method())||(u.pathname.startsWith('/api/')&&!['/api/dashboard','/api/longitudinal'].includes(u.pathname))){
      denied.push({path:u.pathname,method:req.method()});return route.abort();
    }
    if(replay&&u.pathname==='/api/dashboard'&&req.method()==='GET') return route.fulfill({status:200,json:snapshot,headers:{'Cache-Control':'no-store'}});
    return route.continue();
  });
  page.on('pageerror',err=>errors.push(err.message));
  page.on('response',resp=>{const x=new URL(resp.url());if(x.origin===origin&&resp.status()>=400)httpErrors.push({path:x.pathname,status:resp.status()});});
  await page.goto('/?lang=en',{waitUntil:'networkidle'});
  const notice=page.locator('.service-notice-dialog[open]');if(await notice.count())await notice.getByRole('button',{name:/^(Cerrar avisos|Close notices)$/}).click();
  if(await page.locator('html').getAttribute('data-theme')!==info.project.use.colorScheme)await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme',info.project.use.colorScheme);
  const before=await page.request.get(origin+'/__fixture-check',{maxRedirects:0});
  expect(await before.json()).toMatchObject({synthetic:true,storedObjects:3,bytesUnchanged:true,blockedOutbound:0});
  // Refresh only the *local mocked client response*; no real collection route is accessible.
  replay=true;await page.locator('.refresh-button').click();
  const nav=page.locator('.masthead nav');
  for(const language of ['en','es']){
    const es=language==='es';
    await page.getByRole('button',{name:es?'Español':'English',exact:true}).click();
    await expect(page.locator('html')).toHaveAttribute('lang',language);
    await nav.getByRole('link',{name:es?'Prioridades':'Briefing',exact:true}).click();
    const list=page.locator('.vulnerability-row');
    await expect(list).toHaveCount(rows.length);
    const visible=await list.evaluateAll(items=>items.map(row=>({
      id:row.querySelector('.vulnerability-id').textContent.trim(),
      cvss:row.querySelector('[data-score-metric="cvss"] .score-evidence-value').textContent,
      priority:row.querySelector('[data-score-metric="priority"] .score-evidence-value').textContent,
      category:row.querySelector('[data-score-metric="cvss"]').getAttribute('data-score-state'),
      meta:row.querySelector('.vulnerability-meta').textContent,
    })));
    for(const entry of visible){
      const item=rows.find(x=>x.id===entry.id);
      expect(item).toBeTruthy();
      expect(compact(entry.priority),entry.id).toBe(decimal(item.priorityScore,language)+'/10');
      expect(compact(entry.cvss),entry.id).toBe(item.cvssScore===null?'—':decimal(item.cvssScore,language)+'/10');
      expect(entry.category,entry.id).toBe(item.cvssScore===null?'unavailable':'consistent');
      expect(compact(entry.meta),entry.id).toContain(item.epssScore===null?'EPSS—':'EPSS'+compact(percent(item.epssScore,language)));
    }
    expect(new Set(visible.map(x=>x.id)).size).toBe(rows.length);
    const critical=rows.filter(x=>!x.cisaKev&&!x.knownExploited&&!x.knownRansomwareUse&&x.cvssScore!==null&&x.cvssScore>=9).length;
    const queue=page.getByRole('button',{name:es?'CVSS ≥9 fuera de KEV':'CVSS ≥9 outside KEV',exact:true});
    await queue.click();await expect(list).toHaveCount(critical);await expect(queue).toHaveAttribute('aria-pressed','true');
    await queue.click();await expect(list).toHaveCount(rows.length);
    const wanted=list.filter({has:page.locator('.vulnerability-id').getByText(pair.id,{exact:true})});
    await wanted.locator('.vulnerability-main').click();
    const dialog=page.locator('dialog.detail-dialog');
    await expect(dialog).toHaveAccessibleName(pair.id);
    expect(compact(await dialog.locator('[data-score-metric="cvss"] .score-evidence-value').textContent())).toBe(decimal(pair.cvssScore,language)+'/10');
    expect(compact(await dialog.locator('[data-score-metric="priority"] .score-evidence-value').textContent())).toBe(decimal(pair.priorityScore,language)+'/10');
    if(pair.cvssVector){await dialog.locator('details.cvss-vector summary').click();await expect(dialog.locator('details.cvss-vector code')).toHaveText(pair.cvssVector);}
    await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();
    await expect(wanted.locator('.vulnerability-main')).toBeFocused();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(()=>document.documentElement.clientWidth)+1);
    // Deliberately do not attach real CVE screenshots to the public repository.
    await info.attach('snapshot-replay-'+language,{body:JSON.stringify({inputSha256:expectedHash,rows:rows.length,criticalQueue:critical,priorityAndCvssDistinct:rows.filter(r=>r.cvssScore!==null&&r.priorityScore!==r.cvssScore).length,missingCvss:rows.filter(r=>r.cvssScore===null).length,missingEpss:rows.filter(r=>r.epssScore===null).length}),contentType:'application/json'});
  }
  expect(denied).toEqual([]);expect(errors).toEqual([]);expect(httpErrors).toEqual([]);
  const after=await page.request.get(origin+'/__fixture-check',{maxRedirects:0});
  expect(await after.json()).toMatchObject({synthetic:true,storedObjects:3,bytesUnchanged:true,blockedOutbound:0});
});
