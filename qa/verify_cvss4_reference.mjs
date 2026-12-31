/**
 * File-only cross-check of CVSS 4.0 source vectors with the FIRST reference
 * calculator (BSD-2-Clause; not vendored, not a production dependency).
 * Local official source: https://github.com/FIRSTdotorg/cvss-v4-calculator/tree/c5b0d409ae9f57c44264c6ce5f27d89298e1d32a
 * Usage: node qa/verify_cvss4_reference.mjs /path/to/official-checkout /path/to/read-only-dashboard.json
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import vm from "node:vm";
const expected = {
  "metrics.js":"99ee2643587071bf744cd090c4bb2db58d523ed0276efd809871b00a12985a4c",
  "cvss_lookup.js":"d533fe625d95e15b7b488a4bf93dab5f7df16b7e38b0c8ee01281d7b31a8165e",
  "max_composed.js":"be707cc82c17993a04a84e47b1a8aaa1d0d212b56852254659ce77fd7d959f63",
  "max_severity.js":"f838ecb41bfd5114456e7fa7df8a8449ca2735c176867886fa34bd011dee0b24",
  "cvss_score.js":"453ce6767b5c3939b51d1f21315f2649e47b5abeca674be287e94b524472a1bc",
};
const digest = value => createHash("sha256").update(value).digest("hex");
if(process.argv.length!==4)throw Error("Supply two local paths: pinned FIRST source checkout and saved JSON snapshot");
const root=resolve(process.argv[2]), raw=readFileSync(process.argv[3]), data=JSON.parse(raw);
if(data.dataMode!=="sites-native"||!Array.isArray(data.vulnerabilities)||data.vulnerabilities.length>160)throw Error("Native public sample required");
const context=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
for(const [file,sha] of Object.entries(expected)){
 const bytes=readFileSync(resolve(root,file));
 if(digest(bytes)!==sha)throw Error("Reference source digest mismatch: "+file);
 vm.runInContext(bytes.toString("utf8"),context,{timeout:1000,filename:file});
}
vm.runInContext(`
function checkedVector(vector){
 if(typeof vector!=="string")throw Error("missing CVSS vector");
 const pieces=vector.split("/");if(pieces.shift()!=="CVSS:4.0")throw Error("version");
 const keys=Object.keys(expectedMetricOrder);
 const selected=Object.fromEntries(keys.map(k=>[k,"X"]));
 const seen=new Set();let order=-1;
 for(const part of pieces){const [k,v,...tail]=part.split(":");const index=keys.indexOf(k);if(tail.length||index<=order||!expectedMetricOrder[k]?.includes(v))throw Error("vector metric");order=index;seen.add(k);selected[k]=v;}
 for(const k of keys.slice(0,11))if(!seen.has(k)||selected[k]==="X")throw Error("missing base");
 const base={...selected};for(const k of keys.slice(11))base[k]="X";
 const score=s=>cvss_score(s,cvssLookup_global,maxSeverity,macroVector(s));
 return {base:score(base),full:score(selected),nonDefaultOptional:keys.slice(11).filter(k=>selected[k]!=="X")};
}
`,context,{timeout:1000});
let checked=0,baseMatches=0,fullMatches=0;const failures=[],baseDifferent=[];
for(const x of data.vulnerabilities.filter(x=>x.cvssVersion==="4.0")){
 checked++;
 try{
  context.inputVector=x.cvssVector;
  const result=vm.runInContext("checkedVector(inputVector)",context,{timeout:1000});
  if(!Number.isFinite(result.base)||!Number.isFinite(result.full))throw Error("non-finite reference score");
  if(x.cvssScore===result.base)baseMatches++;else baseDifferent.push(x.id);
  if(x.cvssScore===result.full)fullMatches++;else failures.push({id:x.id,reason:"source score differs from supplied complete vector"});
 }catch(e){failures.push({id:x.id,reason:e.message});}
}
const status=checked===0?"NOT_TESTED":failures.length?"FAIL":"PASS";
console.log(JSON.stringify({status,referenceCommit:"c5b0d409ae9f57c44264c6ce5f27d89298e1d32a",referenceSource:"https://github.com/FIRSTdotorg/cvss-v4-calculator",referenceHashes:expected,inputSha256:digest(raw),checked,baseMatches,fullMatches,baseDifferent:baseDifferent.length,failures,scope:"Numerical comparison of saved source scores against supplied full and base-only vectors, not source authentication, scoring-vector correctness for affected products, or local risk."},null,2));
process.exitCode=status==="FAIL"?1:status==="NOT_TESTED"?2:0;
