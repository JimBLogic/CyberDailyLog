/** Local-only UI: fixture + real compiled Dashboard, no collection or production access. */
import { test, expect } from '@playwright/test';

const origin='http://127.0.0.1:4173';
const ids=['90001','90002','90003','90004','90005','90006','90007','90008','90009'].map(x=>'CVE-2099-'+x);
const words={
 en:{lang:'English',brief:'Briefing',today:'Today',advanced:'Open advanced panel',priority:'CDL priority',legacy:'Report priority',sort:'Priority',group:'Technical severity and review priority, separate metrics',critical:'Critical',medium:'Medium',high:'High',missing:'No score',zero:'None (CVSS 0)',conflict:'Review conflict',unversioned:'Version unverified'},
 es:{lang:'Español',brief:'Prioridades',today:'Hoy',advanced:'Abrir panel avanzado',priority:'Prioridad CDL',legacy:'Prioridad del informe',sort:'Prioridad',group:'Severidad técnica y prioridad de revisión, métricas separadas',critical:'Crítica',medium:'Media',high:'Alta',missing:'Sin puntuación',zero:'Ninguna (CVSS 0)',conflict:'Revisar conflicto',unversioned:'Versión no verificada'},
};
const normalize=s=>s.replace(/\s+/gu,' ').trim();
const value=(n,language)=>n===null?'—':new Intl.NumberFormat(language==='es'?'es-ES':'en-GB',{minimumFractionDigits:1,maximumFractionDigits:1}).format(n);
const pickRow=(page,id)=>page.locator('.vulnerability-row').filter({has:page.locator('.vulnerability-id').filter({hasText:new RegExp('^'+id+'$')})});
const metric=(scope,kind)=>scope.locator('[data-score-metric="'+kind+'"]');
const expectedRows=[
 {priority:2.9,cvss:9.8,version:'3.1',state:'consistent',category:'critical'},
 {priority:2.8,cvss:10,version:'3.1',state:'consistent',category:'critical'},
 {priority:0,cvss:null,version:null,state:'unavailable',category:'missing'},
 {priority:0,cvss:0,version:'3.1',state:'zero',category:'zero'},
 {priority:2.9,cvss:5.5,version:'3.1',state:'consistent',category:'medium'},
 {priority:1,cvss:9.8,version:'3.1',state:'conflict',category:'conflict'},
 {priority:1,cvss:9.8,version:null,state:'unversioned',category:'unversioned'},
 {priority:1,cvss:9.8,version:'2.0',state:'consistent',category:'high'},
 {priority:5.5,cvss:null,version:null,state:'unavailable',category:'missing'},
];
async function inspect(scope, row, lang, legacy=false) {
  const w=words[lang], group=scope.locator('.score-evidence');
  await expect(group).toHaveCount(1);
  await expect(group).toBeVisible();
  await expect(group).toHaveAccessibleName(w.group);
  const c=metric(group,'cvss'), p=metric(group,'priority');
  await expect(c).toHaveCount(1); await expect(p).toHaveCount(1);
  await expect(c).toHaveAttribute('data-score-state',row.state);
  await expect(c.locator('.score-evidence-label')).toHaveText('CVSS'+(row.version?' v'+row.version:''));
  expect(normalize(await c.locator('.score-evidence-value').innerText()).replace(/\s/gu,'')).toBe(value(row.cvss,lang)+(row.cvss===null?'':'/10'));
  await expect(c.locator('.score-evidence-category')).toHaveText(w[row.category]);
  await expect(p.locator('.score-evidence-label')).toHaveText(legacy?w.legacy:w.priority);
  // Unit styling may introduce whitespace; compare content, not pixels.
  expect(normalize(await p.locator('.score-evidence-value').innerText()).replace(/\s/gu,'')).toBe(value(row.priority,lang)+'/10');
  expect(await p.getAttribute('class')).not.toMatch(/severity-(critical|high|medium|low|unknown)/);
  if(row.state!=='consistent') await expect(c).not.toHaveClass(/severity-(critical|high|medium|low)(\s|$)/);
  else await expect(c).toHaveClass(new RegExp('severity-'+row.category+'(?:\\s|$)'));
  // Prevent a label-value permutation or visual overlap (including CSS order/grid regressions).
  const geometry=await group.evaluate(g=>{
    const rect=node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
    const contained=(r,b)=>r.left>=b.left-1&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1;
    const block=key=>g.querySelector('[data-score-metric="'+key+'"]');
    const info=b=>{
      const l=b.querySelector('.score-evidence-label'), v=b.querySelector('.score-evidence-value');
      const box=rect(b),label=rect(l),val=rect(v);
      return {box,label,val,order:!!(l.compareDocumentPosition(v)&Node.DOCUMENT_POSITION_FOLLOWING),labelBeforeValue:label.bottom<=val.top+1,visible:[b,l,v].every(n=>{const s=getComputedStyle(n),r=rect(n);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility==='visible'&&Number(s.opacity)>0&& !n.closest('[aria-hidden=true]');}),within:contained(label,box)&&contained(val,box),overflow:[b,l,v].some(n=>n.scrollWidth>n.clientWidth+1)};
    };
    const c=block('cvss'),p=block('priority'),ci=info(c),pi=info(p),gb=rect(g);
    const separated=ci.box.right<=pi.box.left+1||pi.box.right<=ci.box.left+1||ci.box.bottom<=pi.box.top+1||pi.box.bottom<=ci.box.top+1;
    const visualOrder=(ci.box.bottom<=pi.box.top+1)||(ci.box.right<=pi.box.left+1&&ci.box.top<pi.box.bottom&&pi.box.top<ci.box.bottom);
    return {cvss:ci,priority:pi,domOrder:!!(c.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING),separated,visualOrder,within:contained(ci.box,gb)&&contained(pi.box,gb)};
  });
  for (const k of ['cvss','priority']) {
    expect(geometry[k].order,k+' label before numeric in DOM').toBe(true);
    expect(geometry[k].labelBeforeValue,k+' label visually above numeric').toBe(true);
    expect(geometry[k].visible,k+' label and numeric visible').toBe(true);
    expect(geometry[k].within,k+' no label/value outside card').toBe(true);
    expect(geometry[k].overflow,k+' no clipped horizontal label/value').toBe(false);
  }
  expect(geometry.domOrder,'CVSS first in reading order').toBe(true);
  expect(geometry.visualOrder,'CVSS first visually').toBe(true);
  expect(geometry.separated,'independent boxes not overlapping').toBe(true);
  expect(geometry.within,'both boxes remain within group').toBe(true);
}
async function styleOf(locator) {
  return locator.evaluate(g=>{
    const style=e=>{const s=getComputedStyle(e);return [s.color,s.backgroundColor,s.borderTopColor,s.fontWeight];};
    return [style(g),style(g.querySelector('.score-evidence-value'))];
  });
}
async function layout(page, info, label) {
  await page.evaluate(()=>document.fonts.ready);
  const dimensions=await page.evaluate(()=>({width:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
  expect(dimensions.width,label+' expected viewport').toBe(info.project.use.viewport.width);
  expect(dimensions.scroll,label+' document overflow').toBeLessThanOrEqual(dimensions.client+1);
}
async function dismiss(page) {
  const notice=page.locator('.service-notice-dialog[open]');
  if(await notice.count()) await notice.getByRole('button',{name:/^(Cerrar avisos|Close notices)$/}).click();
}
test('distinct CVSS and priority in real PriorityCard, rows and detail; local native + legacy EN/ES',async({page,context},info)=>{
  expect(info.project.use.baseURL).toBe(origin);
  const errors=[], blocked=[], rscResponses=[], badResponses=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',response=>{const url=new URL(response.url());if(url.origin!==origin)return;if(url.pathname.endsWith('.rsc'))rscResponses.push(response.status());if(response.status()>=400)badResponses.push({path:url.pathname,status:response.status()});});
  let legacy=null;
  // No route goes outside the local fixture. API is strict read-only and bounded.
  await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin||!['GET','HEAD'].includes(req.method())||
       (u.pathname.startsWith('/api/')&&!['/api/dashboard','/api/longitudinal'].includes(u.pathname))){
      blocked.push({origin:u.origin,path:u.pathname,method:req.method()});return route.abort();
    }
    if(legacy&&u.pathname==='/api/dashboard'&&req.method()==='GET') return route.fulfill({status:200,json:legacy,headers:{'Cache-Control':'no-store'}});
    return route.continue();
  });
  const fixtures=await page.request.get(origin+'/__fixture-check',{maxRedirects:0});
  expect(fixtures.ok()).toBe(true);
  expect(await fixtures.json()).toMatchObject({synthetic:true,bytesUnchanged:true,blockedOutbound:0});
  const response=await page.request.get(origin+'/api/dashboard',{maxRedirects:0});
  expect(response.ok()).toBe(true);
  const snapshot=await response.json();
  expect(snapshot.dataMode).toBe('sites-native');
  expect(snapshot.vulnerabilities.map(x=>x.id)).toEqual(ids);
  for(const [i,row] of snapshot.vulnerabilities.entries()){
    expect(row.priorityScore).toBe(expectedRows[i].priority);
    expect(row.cvssScore).toBe(expectedRows[i].cvss);
    expect(row.cvssVersion).toBe(expectedRows[i].version);
  }
  const starting=await page.goto('/?lang=en',{waitUntil:'networkidle'});
  expect(starting.ok()).toBe(true); await dismiss(page);
  if(await page.locator('html').getAttribute('data-theme')!==info.project.use.colorScheme) await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme',info.project.use.colorScheme);
  const nav=page.locator('.masthead nav');
  for(const mode of ['native','legacy']){
    if(mode==='legacy'){
      // Synthetic client-state mode switch only. Legacy server/network collection is NOT exercised.
      legacy={...structuredClone(snapshot),dataMode:'repository-snapshot',deliveryOrigin:'bundled-snapshot',
        nativeDaily:undefined,nativeRuntime:undefined,nativeSampleComparison:undefined,
        nextRefreshAt:new Date(Date.now()+3600_000).toISOString()};
      await page.locator('.refresh-button').click();
      await expect(page.locator('.site-shell')).not.toHaveAttribute('data-native-triage','true');
    }else await expect(page.locator('.site-shell')).toHaveAttribute('data-native-triage','true');
    for(const lang of ['en','es']){
      const w=words[lang];
      await page.getByRole('button',{name:w.lang,exact:true}).click();
      await expect(page.locator('html')).toHaveAttribute('lang',lang);
      await nav.getByRole('link',{name:w.today,exact:true}).click();
      await expect(page).toHaveURL(origin+'/?lang='+lang);
      if(mode==='native'){
        await page.evaluate(()=>window.scrollTo(0,0));
        await expect(page.locator('#daily-triage-title')).toBeVisible();
        const fold=await page.locator('#daily-triage-title').evaluate(h=>({top:h.getBoundingClientRect().top,bottom:h.getBoundingClientRect().bottom,vh:innerHeight}));
        expect(fold.bottom,'first-screen daily brief title').toBeLessThanOrEqual(fold.vh);
        const first=page.locator('.triage-queues button').first();
        const action=await first.evaluate(e=>({top:e.getBoundingClientRect().top,height:e.getBoundingClientRect().height,vh:innerHeight}));
        expect(action.top+action.height,'complete first actionable queue within initial viewport').toBeLessThanOrEqual(action.vh+1);
        expect(action.height).toBeGreaterThanOrEqual(44);
        await info.attach('first-fold-'+lang,{body:JSON.stringify({title:fold,firstQueue:action}),contentType:'application/json'});
        await page.screenshot({path:info.outputPath(`score-home-${lang}.png`)});

        await expect(page.locator('#native-advanced')).toHaveJSProperty('open',false);
        await page.getByRole('button',{name:w.advanced}).click();
        await expect(page.locator('#native-advanced')).toHaveJSProperty('open',true);
      }
      const card=page.locator('.priority-card');
      await expect(card.locator('.priority-title-button')).toHaveText(ids[8]);
      await inspect(card,expectedRows[8],lang,mode==='legacy');
      const picks=page.locator('.daily-pick');
      await expect(picks).toHaveCount(3);
      await expect(picks.first()).toContainText(ids[8]);
      const knownPick=picks.filter({hasText:ids[0]});
      await expect(knownPick).toContainText('CVSS v3.1 '+(lang==='es'?'9,8':'9.8')+'/10');
      await expect(knownPick).toContainText((mode==='native'?w.priority:w.legacy)+' '+(lang==='es'?'2,9':'2.9')+'/10');
      await layout(page,info,mode+' '+lang+' card');

      await nav.getByRole('link',{name:w.brief,exact:true}).click();
      const rows=page.locator('.vulnerability-row');
      await expect(rows).toHaveCount(ids.length);
      const sort=page.locator('.sort-group');
      await sort.getByRole('button',{name:w.sort,exact:true}).click();
      const top2=await rows.locator('.vulnerability-id').allTextContents();
      expect(top2[0]).toBe(ids[8]);expect(new Set(top2.slice(1,3))).toEqual(new Set([ids[0],ids[4]]));
      await sort.getByRole('button',{name:'CVSS',exact:true}).click();
      await expect(rows.first().locator('.vulnerability-id')).toHaveText(ids[1]);
      expect(new Set((await rows.locator('.vulnerability-id').allTextContents()).slice(-2))).toEqual(new Set([ids[2],ids[8]]));
      for(let i=0;i<ids.length;i++) await inspect(pickRow(page,ids[i]),expectedRows[i],lang,mode==='legacy');
      const critical=pickRow(page,ids[0]),medium=pickRow(page,ids[4]);
      expect(await styleOf(metric(critical,'priority')),'same priority unaffected by CVSS category').toEqual(await styleOf(metric(medium,'priority')));
      expect(await styleOf(metric(critical,'cvss')),'CVSS category visual distinction').not.toEqual(await styleOf(metric(medium,'cvss')));
      await layout(page,info,mode+' '+lang+' rows');
      await pickRow(page,ids[0]).scrollIntoViewIfNeeded();
      if(mode==='native') await page.screenshot({path:info.outputPath(`score-list-${lang}.png`)});
      const shown=[0,2,3,5,6,7,8];
      for(const i of shown){
        const opener=pickRow(page,ids[i]).locator('.vulnerability-main');
        const watch=pickRow(page,ids[i]).locator('.watch-button');
        const box=await watch.boundingBox();expect(box.height,'watch touch height').toBeGreaterThanOrEqual(44);expect(box.width,'watch touch width').toBeGreaterThanOrEqual(44);
        await opener.focus(); await expect(opener).toBeFocused();
        if(i===0&&info.project.use.hasTouch) await opener.tap(); else await page.keyboard.press('Enter');
        const dialog=page.locator('dialog.detail-dialog');
        await expect(dialog).toBeVisible(); await expect(dialog).toHaveAccessibleName(ids[i]);
        await inspect(dialog,expectedRows[i],lang,mode==='legacy');
        if(i===0||i===2||i===3){
          const epss=dialog.locator('.dialog-scoreline > div').filter({has:page.getByText(lang==='en'?'EPSS · 30 days':'EPSS · 30 días',{exact:true})});
          const observed=normalize(await epss.locator('strong').innerText()).replace(/\s/gu,'');
          expect(observed).toBe(i===0?(lang==='es'?'1,626%':'1.626%'):i===2?'—':'0%');
        }
        if(i===0){
          const guide=dialog.locator('details.evidence-guide').first();
          await guide.locator('summary').click();
          await expect(guide.locator('p')).toContainText(new RegExp(mode==='native'?w.priority:w.legacy,'i'));
          await guide.locator('summary').click();
          const vector=dialog.locator('details.cvss-vector');
          await vector.locator('summary').click();
          await expect(vector.locator('code')).toHaveText('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H');
        }
        await layout(page,info,mode+' '+lang+' detail '+ids[i]);
        await page.keyboard.press('Escape');
        await expect(dialog).not.toBeVisible(); await expect(opener).toBeFocused();
      }
      if(mode==='native'){
        await nav.getByRole('link',{name:lang==='en'?'Methodology':'Método',exact:true}).click();
        await expect(page.locator('[data-native-view="methodology"] h1')).toHaveText(lang==='en'?'From source to priority':'De la fuente a la prioridad');
        const methodHeading=await page.locator('main h1').innerText();
        await nav.getByRole('link',{name:lang==='en'?'Project':'Proyecto',exact:true}).click();
        await expect(page.locator('main h1')).not.toHaveText(methodHeading);
        await page.goBack();
        await expect(page).toHaveURL(origin+'/?lang='+lang+'#methodology');
        await expect(nav.getByRole('link',{name:lang==='en'?'Methodology':'Método',exact:true})).toHaveAttribute('aria-current','page');
        await expect(page.locator('[data-native-view="methodology"] h1')).toBeVisible();
      }
      await nav.getByRole('link',{name:w.today,exact:true}).click();
      await expect(page).toHaveURL(origin+'/?lang='+lang);
      await expect(nav.getByRole('link',{name:w.today,exact:true})).toHaveAttribute('aria-current','page');
    }
  }
  const final=await page.request.get(origin+'/__fixture-check',{maxRedirects:0});
  expect(final.ok()).toBe(true);
  expect(await final.json()).toMatchObject({synthetic:true,bytesUnchanged:true,blockedOutbound:0});
  expect(blocked).toEqual([]);expect(errors).toEqual([]);
  expect(rscResponses.every(status=>status>=200&&status<300)).toBe(true);
  expect(rscResponses.length,'bounded RSC navigation requests').toBeLessThanOrEqual(10);
  expect(badResponses,'no failed first-party resources, including RSC').toEqual([]);
  await info.attach('network-readback',{body:JSON.stringify({rscResponses,badResponses,blocked,errors}),contentType:'application/json'});
});
