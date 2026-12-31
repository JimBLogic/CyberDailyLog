/** Independent synthetic boundary table: compare only the native collector's pure score function.
 * No provider query or module invocation that collects data; the evaluated module has stub imports.
 */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const requireDashboard=createRequire(new URL('../dashboard/package.json',import.meta.url));
const ts=requireDashboard('typescript');
const text=readFileSync(new URL('../dashboard/lib/official-backup.ts',import.meta.url),'utf8')+'\nexport { initialPriority };';
const js=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const sandbox={exports:{},require:()=>({})};
vm.runInNewContext(js,sandbox,{timeout:1000});
// Expected contribution in integer hundredths, table-driven at both sides of each documented threshold.
const cvss=[[null,0],[0,0],[3.9,0],[4,50],[6.9,50],[7,125],[8.9,125],[9,200],[10,200]];
const epss=[[null,0],[0,0],[.00999,0],[.01,35],[.09999,35],[.1,100],[.49999,100],[.5,200],[1,200]];
test('all 324 boundary/flag profiles agree with independent integer-hundredth model',()=>{
 let observations=0;
 for(const cisaKev of [false,true])for(const knownRansomwareUse of [false,true])for(const [cvssScore,c] of cvss)for(const[epssScore,e]of epss){
  const score=sandbox.exports.initialPriority({cisaKev,knownRansomwareUse,cvssScore,epssScore});
  const raw=50+(cisaKev?500:0)+(knownRansomwareUse?200:0)+c+e;
  const expected=Math.floor((Math.min(raw,1000)+5)/10)/10;
  assert.equal(score,expected,JSON.stringify({cisaKev,knownRansomwareUse,cvssScore,epssScore}));
  observations++;
 }
 assert.equal(observations,324);
});
