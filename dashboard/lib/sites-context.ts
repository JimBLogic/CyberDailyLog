import {readBoundedJson,readBoundedText} from './bounded-json';
import {essentialServerUrl} from './network-policy';
import {safeWebUrl} from './safe-url';
import type {AnalystItem,CommunitySignal,SourceHealth} from './types';

export function sourceText(value:string,limit=700) {
  let text=value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1');
  for(let i=0;i<3;i++) text=text.replace(/&#;x26;#;?/gi,'&#').replace(/&(?:amp|lt|gt|quot|apos|#39|#x27|#\d+|#x[0-9a-f]+);/gi,entity=>{
    const named:Record<string,string>={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'",'&#x27;':"'"};
    if(named[entity.toLowerCase()])return named[entity.toLowerCase()];
    const hex=/^&#x/i.test(entity);const n=parseInt(entity.slice(hex?3:2,-1),hex?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):' ';
  });
  return text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,limit);
}
const rssField=(item:string,key:string)=>item.match(new RegExp(`<${key}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${key}>`,'i'))?.[1]??'';
const validDate=(value:string,now:number)=>{const n=Date.parse(value);return Number.isFinite(n)&&n>=Date.UTC(2000,0,1)&&n<=now+300000?new Date(n).toISOString():''};
export function parseSansFeed(xml:string,now=Date.now()) {
  if(!/<rss\b/i.test(xml)||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Invalid RSS');
  const rows=[...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].slice(0,100);
  const items=rows.flatMap(row=>{
    const raw=row[1],title=sourceText(rssField(raw,'title'),240),publishedAt=validDate(sourceText(rssField(raw,'pubDate')),now);
    const sourceUrl=safeWebUrl(sourceText(rssField(raw,'link'),2000));
    if(!title||!publishedAt||now-Date.parse(publishedAt)>7*86400000||!sourceUrl||new URL(sourceUrl).hostname!=='isc.sans.edu')return [];
    return [{title,publishedAt,sourceUrl,sourceName:'SANS ISC',author:null,excerpt:sourceText(rssField(raw,'description'),520)} as AnalystItem];
  });
  return {received:rows.length,items:items.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)).slice(0,4)};
}
export function parseCommunity(value:unknown,now=Date.now()) {
  const payload=value as {hits?:unknown[]};if(!payload||!Array.isArray(payload.hits))throw Error('Invalid HN payload');
  const rows=payload.hits.slice(0,40);
  const items=rows.flatMap(raw=>{
    const row=raw as Record<string,unknown>;
    const title=sourceText(typeof row.title==='string'?row.title:'',240);
    const id=typeof row.objectID==='string'&&/^\d{1,20}$/.test(row.objectID)?row.objectID:null;
    const publishedAt=validDate(typeof row.created_at==='string'?row.created_at:'',now);
    const score=Number(row.points),comments=Number(row.num_comments);
    if(!id||!publishedAt||now-Date.parse(publishedAt)>7*86400000||!Number.isSafeInteger(score)||!Number.isSafeInteger(comments)||score<5||comments<2||!/(secur|vulnerab|\bCVE\b|ransom|malware|breach|privacy|exploit|cyber)/i.test(title))return [];
    const discussionUrl=`https://news.ycombinator.com/item?id=${id}`;
    return [{title,sourceName:'Hacker News',sourceUrl:safeWebUrl(row.url,discussionUrl),discussionUrl,score,comments,publishedAt,caveat:'Community interest is not verified threat intelligence.'} as CommunitySignal];
  });
  return {received:rows.length,items:items.sort((a,b)=>b.score-a.score).slice(0,4)};
}

export async function collectSitesContext() {
  const collect=async(source:string,label:string,url:string,kind:'rss'|'json')=>{
    const start=Date.now();let received=0;let items:AnalystItem[]|CommunitySignal[]=[];let error:string|null=null;
    try {
      const response=await fetch(essentialServerUrl(url),{redirect:'manual',headers:{Accept:kind==='rss'?'application/rss+xml, application/xml':'application/json'},signal:AbortSignal.timeout(7000)});
      if(!response.ok){await response.body?.cancel().catch(()=>{});throw Error(`HTTP ${response.status}`);}
      const parsed=kind==='rss'?parseSansFeed(await readBoundedText(response,2*1024*1024)):parseCommunity(await readBoundedJson(response,1024*1024));
      received=parsed.received;items=parsed.items;
    } catch(e) {error=e instanceof Error&&/^HTTP \d{3}$/.test(e.message)?e.message:'Source timeout, invalid payload or network failure';}
    const health:SourceHealth={source,label,status:error?'failed':'healthy',required:false,durationMs:Date.now()-start,itemsReceived:received,itemsAccepted:items.length,itemsRejected:received-items.length,finishedAt:new Date().toISOString(),error};
    return {health,items};
  };
  const hn=new URL('https://hn.algolia.com/api/v1/search_by_date');hn.searchParams.set('tags','story');hn.searchParams.set('query','security');hn.searchParams.set('hitsPerPage','40');hn.searchParams.set('numericFilters',`created_at_i>${Math.floor(Date.now()/1000)-7*86400}`);
  const [sans,community]=await Promise.all([
    collect('rss_sans_isc','SANS ISC','https://isc.sans.edu/rssfeed_full.xml','rss'),
    collect('hacker_news','Hacker News',hn.href,'json'),
  ]);
  return {analystBriefs:sans.items as AnalystItem[],communitySignals:community.items as CommunitySignal[],sourceHealth:[sans.health,community.health]};
}
