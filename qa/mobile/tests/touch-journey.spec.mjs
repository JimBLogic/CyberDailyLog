/** Chromium mobile touch emulation with actual viewport-coordinate taps and swipes. */
import {test, expect} from '@playwright/test';
const origin='http://127.0.0.1:4173';
const words={en:{known:'Known exploitation',brief:'Briefing',today:'Today',close:'Close'},es:{known:'Explotación conocida',brief:'Prioridades',today:'Hoy',close:'Cerrar'}};
async function tapVisible(page, locator) {
  const box=await locator.boundingBox();
  expect(box,'tap target must have a box').toBeTruthy();
  const {width,height}=page.viewportSize();
  expect(box.width,'touch target width').toBeGreaterThanOrEqual(44);
  expect(box.height,'touch target height').toBeGreaterThanOrEqual(44);
  expect(box.x).toBeGreaterThanOrEqual(-1); expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.x+box.width).toBeLessThanOrEqual(width+1);expect(box.y+box.height).toBeLessThanOrEqual(height+1);
  const hit=await locator.evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),{x:box.x+box.width/2,y:box.y+box.height/2});
  expect(hit,'tap center must reach the intended control, not an overlay').toBe(true);
  await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
}
async function swipe(cdp,x,start,end) {
  const point=y=>[{x,y,id:1,radiusX:2,radiusY:2,force:1}];
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(start)});
  for(let i=1;i<=12;i++){
    await new Promise(resolve=>setTimeout(resolve,25));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(Math.round(start+(end-start)*i/12))});
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function waitForScrollSettled(page, selector){
  // Wait for observed position stability rather than tapping during native inertial movement.
  const values=[];
  for(let i=0;i<30;i++){
    const v=await page.evaluate(sel=>sel?document.querySelector(sel).scrollTop:scrollY,selector);
    values.push(v);if(values.length>=4&&values.slice(-4).every(n=>Math.abs(n-v)<=1))return v;
    await page.waitForTimeout(100);
  }
  throw Error('Touch scroll did not settle within 3 seconds');
}
function inside(box,viewport){return box&&box.y>=0&&box.y+box.height<=viewport.height&&box.x>=0&&box.x+box.width<=viewport.width;}
for(const lang of ['en','es'])test('touch: first-fold queue → manual scroll → CVE detail → internal swipe → close ('+lang+')',async({page,context},info)=>{
  expect(info.project.use.baseURL).toBe(origin);const denied=[],errors=[],bad=[];
  await context.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin||!['GET','HEAD'].includes(req.method())||(u.pathname.startsWith('/api/')&&!['/api/dashboard','/api/longitudinal'].includes(u.pathname))){denied.push(u.pathname);return route.abort();}
    return route.continue();
  });
  page.on('pageerror',err=>errors.push(err.message));page.on('response',resp=>{if(new URL(resp.url()).origin===origin&&resp.status()>=400)bad.push(resp.status());});
  const fixture=await page.request.get(origin+'/__fixture-check');expect(await fixture.json()).toMatchObject({synthetic:true,storedObjects:3,bytesUnchanged:true,blockedOutbound:0});
  await page.goto('/?lang='+lang,{waitUntil:'networkidle'});
  const notice=page.locator('.service-notice-dialog[open]');if(await notice.count())await notice.getByRole('button',{name:/^(Cerrar avisos|Close notices)$/}).tap();
  if(await page.locator('html').getAttribute('data-theme')!==info.project.use.colorScheme)await page.locator('.theme-toggle').tap();
  const w=words[lang];const {width,height}=page.viewportSize();
  await expect(page.locator('html')).toHaveAttribute('lang',lang);await expect(page.locator('html')).toHaveAttribute('data-theme',info.project.use.colorScheme);
  const first=page.locator('.triage-queues button').first();await expect(first).toContainText(w.known);
  await tapVisible(page,first);await expect(page).toHaveURL(origin+'/?lang='+lang+'#vulnerabilities');
  const rows=page.locator('.vulnerability-row');await expect(rows).toHaveCount(1);
  const cdp=await context.newCDPSession(page);const initial=await page.evaluate(()=>scrollY);
  const opener=rows.first().locator('.vulnerability-main');
  let gestures=0;
  // Gesture-only scroll until the first actionable row is completely within view.
  for(let i=0;i<8;i++){
    let box=await opener.boundingBox();
    if(inside(box,{width,height})&&box.y>=240)break;
    await swipe(cdp,Math.floor(width/2),height-95,Math.floor(height/2));gestures++;
    await waitForScrollSettled(page,null);
  }
  expect(gestures,'a user has to be able to scroll the briefing').toBeGreaterThan(0);
  const final=await page.evaluate(()=>scrollY);expect(final).toBeGreaterThan(initial);
  await tapVisible(page,opener);const dialog=page.locator('dialog.detail-dialog');await expect(dialog).toBeVisible();
  await expect(dialog.locator('.score-evidence')).toBeVisible();
  const body=dialog.locator('.dialog-body'),bodyBox=await body.boundingBox();expect(bodyBox.height,'usable scrollable detail').toBeGreaterThan(100);
  const before=await body.evaluate(el=>({scroll:el.scrollTop,contents:el.scrollHeight,visible:el.clientHeight}));expect(before.contents).toBeGreaterThan(before.visible);
  const distance=Math.min(250,Math.floor(bodyBox.height*.65));const start=Math.floor(bodyBox.y+bodyBox.height*.85);
  await swipe(cdp,Math.floor(bodyBox.x+bodyBox.width/2),start,start-distance);await waitForScrollSettled(page,".dialog-body");
  const bodyScroll=await body.evaluate(el=>el.scrollTop);expect(bodyScroll,'detail swipes use the inner scroller').toBeGreaterThan(before.scroll);
  expect(Math.abs((await page.evaluate(()=>scrollY))-final),'background does not scroll behind detail').toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath('detail-'+lang+'.png')});
  await tapVisible(page,dialog.getByRole('button',{name:w.close,exact:true}));await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  await cdp.detach();expect(denied).toEqual([]);expect(errors).toEqual([]);expect(bad).toEqual([]);
  const check=await page.request.get(origin+'/__fixture-check');expect(await check.json()).toMatchObject({synthetic:true,storedObjects:3,bytesUnchanged:true,blockedOutbound:0});
  await info.attach('touch-observations',{body:JSON.stringify({lang,width,height,gestures,pageScrollDelta:final-initial,detailScrollDelta:bodyScroll-before.scroll}),contentType:'application/json'});
});
