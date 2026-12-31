/** Scoped computed-color audit based on WCAG 2.2 SC 1.4.3; not full WCAG conformance. */
import {test, expect} from '@playwright/test';
const origin='http://127.0.0.1:4173';
// Compute conservative 4.5:1 for all score text, even the larger bold numbers.
async function measure(scope){
 return scope.locator('.score-evidence :is(.score-evidence-label,.score-evidence-value,.score-evidence-unit,.score-evidence-category,.score-evidence-note)').evaluateAll(elements=>{
  const rgb=color=>{const m=color.match(/^rgba?\(\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)(?:,\s*(\d+(?:\.\d+)?))?\s*\)$/);if(!m)throw Error('Unsupported computed color: '+color);return [Number(m[1]),Number(m[2]),Number(m[3]),m[4]===undefined?1:Number(m[4])];};
  const luminosity=values=>values.slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
  return elements.filter(el=>el.getClientRects().length&&el.textContent.trim()).map(el=>{
   const front=rgb(getComputedStyle(el).color);if(front[3]!==1)throw Error('Transparent foreground outside score audit scope');
   let node=el,back=null,gradient=false;
   while(node){const s=getComputedStyle(node);if(s.backgroundImage!=='none')gradient=true;const candidate=rgb(s.backgroundColor);if(candidate[3]===1){back=candidate;break;}if(candidate[3]!==0)throw Error('Semi-transparent layer outside audited solid color scope');node=node.parentElement;}
   if(!back)throw Error('No declared opaque background');
   const [a,b]=[luminosity(front),luminosity(back)].sort((a,b)=>a-b);
   return {metric:el.closest('[data-score-metric]').dataset.scoreMetric,textClass:el.className,text:el.textContent.trim(),ratio:(b+.05)/(a+.05),gradientBackdrop:gradient};
  });
 });
}
for(const lang of ['en','es'])test('declared score foreground/background contrast ('+lang+')',async({page,context},info)=>{
 expect(info.project.use.baseURL).toBe(origin);const denied=[],errors=[],bad=[];
 await context.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==origin||!['GET','HEAD'].includes(req.method())||(u.pathname.startsWith('/api/')&&!['/api/dashboard','/api/longitudinal'].includes(u.pathname))){denied.push(u.pathname);return route.abort();}return route.continue();});
 page.on('pageerror',err=>errors.push(err.message));page.on('response',resp=>{if(new URL(resp.url()).origin===origin&&resp.status()>=400)bad.push(resp.status());});
 await page.goto('/?lang='+lang,{waitUntil:'networkidle'});const notice=page.locator('.service-notice-dialog[open]');if(await notice.count())await notice.getByRole('button',{name:/^(Cerrar avisos|Close notices)$/}).click();
 if(await page.locator('html').getAttribute('data-theme')!==info.project.use.colorScheme)await page.locator('.theme-toggle').click();
 await expect(page.locator('html')).toHaveAttribute('data-theme',info.project.use.colorScheme);await expect(page.locator('html')).toHaveAttribute('lang',lang);
 const nav=page.locator('.masthead nav');await nav.getByRole('link',{name:lang==='en'?'Briefing':'Prioridades',exact:true}).click();
 const rows=page.locator('.vulnerability-row');await expect(rows).toHaveCount(9);
 const results=await measure(page.locator('main'));
 for(const row of await rows.all()){
  await row.locator('.vulnerability-main').click();const dialog=page.locator('dialog.detail-dialog');await expect(dialog).toBeVisible();results.push(...await measure(dialog));await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();
 }
 expect(results.length).toBeGreaterThan(100);
 // The audit samples actual declared foreground and nearest solid background; any
 // textured/gradient backdrop is separately counted and never called full conformance.
 const fail=results.filter(item=>item.ratio<4.5);
 await info.attach('contrast-readback',{body:JSON.stringify({samples:results.length,minRatio:Math.min(...results.map(x=>x.ratio)),gradientSamples:results.filter(x=>x.gradientBackdrop).length,fail}),contentType:'application/json'});
 expect(results.filter(x=>x.gradientBackdrop),'score labels are isolated from decorative gradients').toEqual([]);
 expect(fail,'4.5:1 minimum for score text, no rounding').toEqual([]);expect(denied).toEqual([]);expect(errors).toEqual([]);expect(bad).toEqual([]);
});
