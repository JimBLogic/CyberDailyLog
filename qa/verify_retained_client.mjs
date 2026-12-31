/** Read-only release check for a separately prepared retained client artifact.
 * It verifies declared bytes and static privacy markers, not hosting behavior.
 * No network, writes, parsing/execution of client code, or automatic copying.
 */
import {createHash} from 'node:crypto';
import {lstat, readFile, readdir} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
const sha=data=>createHash('sha256').update(data).digest('hex');
const hex=/^[a-f0-9]{64}$/;
const immutable=/^assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]{8,}\.(?:js|mjs|css|woff2?|ttf|otf|svg|png|jpe?g|webp|avif|gif|ico)$/;
const forbidden=[/\bindexedDB\s*[.(]/i,/document\.cookie/i,/serviceWorker\s*\.\s*register\s*\(/i,/googletagmanager|google-analytics|\bgtag\s*\(|connect\.facebook\.net|\bfbq\s*\(|hotjar|clarity\.ms|doubleclick\.net|googlesyndication|adsbygoogle|fingerprintjs|deviceprint/i];
function require(condition,reason){if(!condition)throw Error(reason);}
async function kind(path,which){const st=await lstat(path);require(!st.isSymbolicLink()&&st[which](),'Expected non-symlink '+which);}
function pathValid(path){return typeof path==='string'&&immutable.test(path)&&!path.includes('..');}
async function verifyEntry(root,entry){
  require(entry&&pathValid(entry.path)&&hex.test(entry.sha256)&&Number.isSafeInteger(entry.bytes)&&entry.bytes>=0,'Malformed asset declaration');
  const path=join(root,entry.path);await kind(path,'isFile');
  const bytes=await readFile(path);require(bytes.length===entry.bytes&&sha(bytes)===entry.sha256,'Byte mismatch: '+entry.path);
}
export async function verifyRetained(clientDir,report){
  const root=resolve(clientDir);await kind(root,'isDirectory');await kind(join(root,'assets'),'isDirectory');await kind(join(root,'.vite'),'isDirectory');
  const manifest=join(root,'.vite','manifest.json');await kind(manifest,'isFile');
  const bytes=await readFile(manifest);
  require(report?.schema==='cdl-client-asset-compat-v1'&&hex.test(report.currentManifestSha256)&&sha(bytes)===report.currentManifestSha256,'Current manifest mismatch');
  const graph=JSON.parse(bytes.toString('utf8'));
  require(graph&&typeof graph==='object'&&!Array.isArray(graph)&&Object.keys(graph).length>0,'Missing current graph');
  for(const record of Object.values(graph)){
    require(record&&pathValid(record.file),'Invalid current graph asset');await kind(join(root,record.file),'isFile');
    for(const field of ['css','assets','imports','dynamicImports']){
      const entries=record[field]??[];require(Array.isArray(entries),'Malformed graph edges');
      for(const value of entries){
        if(field==='css'||field==='assets'){require(pathValid(value),'Invalid graph asset path');await kind(join(root,value),'isFile');}
        else require(typeof value==='string'&&Object.hasOwn(graph,value),'Unresolved graph import');
      }
    }
  }
  require(Array.isArray(report.predecessors)&&report.predecessors.length>=1&&report.predecessors.length<=2,'Expected one or two explicit predecessors');
  require(new Set(report.predecessors.map(p=>p.manifestSha256)).size===report.predecessors.length,'Duplicate predecessor manifest');
  const declared=new Map();
  for(const prev of report.predecessors){
    require(hex.test(prev.manifestSha256),'Invalid preceding manifest hash');
    for(const field of ['assets','unlistedVerifiedIdentical','unlistedRetained']){
      require(Array.isArray(prev[field])&&(field!=='assets'||prev[field].length>0),'Missing predecessor asset evidence');
      require(new Set(prev[field].map(e=>e.path)).size===prev[field].length,'Duplicate asset evidence');
      for(const entry of prev[field]){
        await verifyEntry(root,entry);const prior=declared.get(entry.path);
        require(!prior||prior===entry.sha256,'Conflicting old asset hashes');declared.set(entry.path,entry.sha256);
      }
    }
  }
  require(Array.isArray(report.retained)&&new Set(report.retained.map(e=>e.path)).size===report.retained.length,'Malformed retention list');
  require(Number.isSafeInteger(report.compatibilityBudgetFiles)&&report.compatibilityBudgetFiles>=report.retained.length&&report.compatibilityBudgetFiles<=64,'Compatibility file cap');
  require(Number.isSafeInteger(report.compatibilityBudgetBytes)&&report.compatibilityBudgetBytes>=0&&report.compatibilityBudgetBytes<=2*1024*1024,'Compatibility byte cap');
  let sum=0;
  for(const entry of report.retained){await verifyEntry(root,entry);require(declared.get(entry.path)===entry.sha256,'Undeclared retained asset');sum+=entry.bytes;}
  require(report.retainedFiles===report.retained.length&&report.retainedBytes===sum&&report.compatibilityBudgetBytes>=sum,'Retention totals disagree');
  const scripts=[],session=[],local=[];
  for(const name of (await readdir(join(root,'assets'))).sort()){
    const relative='assets/'+name;require(pathValid(relative),'Unexpected asset filename');await kind(join(root,relative),'isFile');
    if(!/\.m?js$/.test(name))continue;
    const source=await readFile(join(root,relative),'utf8');scripts.push(name);
    require(forbidden.every(pattern=>!pattern.test(source)),'Disallowed privacy marker: '+relative);
    if(/\bsessionStorage\b/.test(source)){
      require(source.includes('__vinext_rsc_initial_reload__'),'Undocumented session guard: '+relative);session.push(name);
    }
    if(/\blocalStorage\b/.test(source)){
      require(['cyberdailylog-watchlist','cyberdailylog-language','cyberdailylog-theme'].every(key=>source.includes(key)),'Undocumented local preference module: '+relative);local.push(name);
    }
  }
  require(session.length>=1&&session.length<=1+report.predecessors.length,'Unexpected session-guard module count');
  require(local.length>=1&&local.length<=1+report.predecessors.length,'Unexpected local-preference module count');
  return {status:'PASS_STATIC_RETAINED_ARTIFACT',predecessors:report.predecessors.length,verifiedOldPaths:declared.size,scripts:scripts.length,sessionGuardModules:session,localPreferenceModules:local,scope:'File bytes and static markers only; pristine privacy tests, actual browser behavior and hosting-controlled processing remain separate.'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{const [client,path,...extra]=process.argv.slice(2);require(client&&path&&!extra.length,'Usage: node qa/verify_retained_client.mjs CLIENT RETENTION_REPORT');await kind(path,'isFile');console.log(JSON.stringify(await verifyRetained(client,JSON.parse(await readFile(path,'utf8'))),null,2));}
  catch(err){console.error(err.message);process.exitCode=1;}
}
