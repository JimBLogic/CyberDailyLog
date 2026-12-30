import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const origin='http://127.0.0.1:4173';
const oldDocument=origin+'/?qa_previous=1&lang=en';
const currentApi=origin+'/api/dashboard';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

async function expectedModules() {
  const previousServer=process.env.CDL_QA_PREVIOUS_SERVER;
  expect(previousServer,'verified previous compiled Worker directory is explicitly supplied').toBeTruthy();
  const client=resolve(previousServer,'../client');
  const manifest=JSON.parse(await readFile(resolve(client,'.vite','manifest.json'),'utf8'));
  const files=[...new Set(Object.values(manifest).map(record=>record.file))];
  const wanted=new Map();
  for (const prefix of ['index','dashboard']) {
    const matches=files.filter(path=>new RegExp('^assets/'+prefix+'-[A-Za-z0-9_-]+\\.js$').test(path));
    expect(matches,'exact previous '+prefix+' hash from manifest').toHaveLength(1);
    const [path]=matches;
    const bytes=await readFile(resolve(client,path));
    wanted.set('/'+path,{role:prefix,sha256:sha(bytes),bytes:bytes.length});
  }
  return wanted;
}
async function currentSnapshot(page) {
  // The documented read-only synthetic API always belongs to the current Worker.
  const response=await page.request.get(currentApi);
  expect(response.ok()).toBe(true);
  expect(response.headers()['x-cdl-qa-ssr']).toBe('current');
  const data=await response.json();
  expect(data.dataMode).toBe('sites-native');
  expect(data.vulnerabilities.map(item=>item.id)).toEqual(['CVE-2099-90001']);
  return {dataMode:data.dataMode,generatedAt:data.generatedAt,nativeDate:data.nativeDaily?.date??null,
    publicationId:data.nativeDaily?.publicationId??null,syntheticIds:data.vulnerabilities.map(item=>item.id)};
}
test('old compiled document hydrates from retained byte-exact assets with current read-only fixture', async ({page,context}, info)=>{
  expect(info.project.use.baseURL).toBe(origin);
  const wanted=await expectedModules();
  const attempts=[];
  const forbidden=[];
  let documentCount=0;
  context.on('request',req=>{
    if(req.isNavigationRequest() && req.resourceType()==='document') documentCount++;
  });
  await context.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url());
    const headers=req.headers();
    const wrongDocument=req.isNavigationRequest() && req.resourceType()==='document' && req.url()!==oldDocument;
    const rsc=url.searchParams.has('_rsc') || headers.rsc==='1' || (headers.accept??'').includes('text/x-component');
    if(url.origin!==origin || !['HEAD','GET'].includes(req.method()) || wrongDocument || rsc ||
       (url.pathname.startsWith('/api/') && url.pathname!=='/api/dashboard')){
      forbidden.push({url:req.url(),method:req.method(),wrongDocument,rsc});
      return route.abort();
    }
    return route.continue();
  });
  page.on('response',response=>{
    const url=new URL(response.url());
    const expectation=wanted.get(url.pathname);
    if(url.origin!==origin || !expectation)return;
    attempts.push((async()=>{
      const bytes=await response.body();
      return {path:url.pathname,status:response.status(),sha256:sha(bytes),bytes:bytes.length,role:expectation.role};
    })());
  });
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const baseline=await currentSnapshot(page);
  const old=await page.goto(oldDocument,{waitUntil:'networkidle'});
  expect(old?.ok()).toBe(true);
  expect(old.headers()['x-cdl-qa-ssr']).toBe('previous');
  expect(old.headers()['cache-control']).toContain('no-store');
  const notice=page.locator('.service-notice-dialog[open]');
  if(await notice.count())await notice.getByRole('button',{name:/^(Cerrar avisos|Close notices)$/}).click();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  const nav=page.locator('.masthead nav');
  await expect(nav.getByRole('link',{name:'Today',exact:true})).toHaveAttribute('aria-current','page');
  // Exercise old client state only, without RSC or a fresh document.
  await nav.getByRole('link',{name:'Sources',exact:true}).click();
  await expect(nav.getByRole('link',{name:'Sources',exact:true})).toHaveAttribute('aria-current','page');
  await expect(page.locator('#main-content')).toBeFocused();
  await page.getByRole('button',{name:'Español',exact:true}).click();
  await expect(page.locator('html')).toHaveAttribute('lang','es');
  await expect(nav.getByRole('link',{name:'Fuentes',exact:true})).toHaveAttribute('aria-current','page');
  const navigated=new URL(page.url());
  expect(navigated.searchParams.get('qa_previous')).toBe('1');
  expect(navigated.searchParams.get('lang')).toBe('es');
  expect(navigated.hash).toBe('#sources');
  expect(documentCount,'one old SSR document, no document replacement').toBe(1);

  const observed=await Promise.all(attempts);
  for(const [path,expected] of wanted) {
    const found=observed.filter(value=>value.path===path);
    expect(found.length,'previous module actually requested: '+expected.role).toBeGreaterThan(0);
    for(const result of found)expect(result).toEqual({path,status:200,sha256:expected.sha256,bytes:expected.bytes,role:expected.role});
  }
  const after=await currentSnapshot(page);
  expect(after).toEqual(baseline);
  const check=await page.request.get(origin+'/__fixture-check');
  expect(check.ok()).toBe(true);
  const readback=await check.json();
  expect(readback.previousWorker).toEqual({storedObjects:3,bytesUnchanged:true,blockedOutbound:0,htmlRequests:1});
  expect(readback).toMatchObject({synthetic:true,storedObjects:3,bytesUnchanged:true,blockedOutbound:0});
  expect(forbidden,'no remote, unexpected API, RSC or replacement document requests').toEqual([]);
  expect(errors,'no uncaught app errors').toEqual([]);
  await info.attach('retained-asset-readback',{body:JSON.stringify({oldSsr:'previous',documentCount,
    observed,unchangedSyntheticSnapshot:after,fixtureReadback:readback,forbiddenRequests:forbidden.length}),contentType:'application/json'});
});
