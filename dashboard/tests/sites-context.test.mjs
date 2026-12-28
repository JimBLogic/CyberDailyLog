import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync} from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const context={exports:{},require:path=>path==='./safe-url'?{safeWebUrl:(value,fallback='')=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:fallback}catch{return fallback}}}:{},Date,URL};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/sites-context.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
const {sourceText:text,parseSansFeed:rss,parseCommunity:hn}=context.exports;const now=Date.parse('2026-11-06T12:00:00Z');
test('SANS malformed and nested entities become plain text; executable markup is removed',()=>{
 assert.equal(text('it&#;x26;#;39;s'),'it\'s');assert.equal(text('&amp;lt;script&amp;gt;alert(1)&amp;lt;/script&amp;gt;safe'),'safe');
});
test('RSS validates dates, own-source URLs, structure and bounded editorial selection',()=>{
 const item=(url,date)=>`<item><title>Security diary</title><pubDate>${date}</pubDate><link>${url}</link><description><![CDATA[<p>Useful context</p>]]></description></item>`;
 const result=rss('<rss><channel>'+item('https://isc.sans.edu/diary/1','Fri, 06 Nov 2026 10:00:00 GMT')+item('https://evil.invalid/','Fri, 06 Nov 2026 10:00:00 GMT')+item('https://isc.sans.edu/diary/2','Fri, 01 Jan 2021 10:00:00 GMT')+'</channel></rss>',now);
 assert.equal(result.received,3);assert.equal(result.items.length,1);assert.equal(result.items[0].excerpt,'Useful context');assert.throws(()=>rss('<!DOCTYPE rss><rss/>',now));
});
test('community interest is filtered, dated and never treated as an exploitation claim',()=>{
 const row={objectID:'123',title:'Security research',created_at:'2026-11-06T10:00:00Z',points:10,num_comments:4,url:'javascript:alert(1)'};
 const result=hn({hits:[row,{...row,objectID:'invalid'},{...row,points:0},{...row,title:'My cooking routine'}]},now);
 assert.equal(result.items.length,1);assert.equal(result.items[0].sourceUrl,'https://news.ycombinator.com/item?id=123');assert.match(result.items[0].caveat,/not verified/);
 assert.throws(()=>hn({},now));
});
