import { collectOfficialSources, type OfficialBackupResult } from "./official-backup";
import {stageObservationBatch,recoverStagedCheckpoint,invalidateLongitudinalReplay,isV2Archive} from "./native-longitudinal-store";
import type {Batch} from "./native-longitudinal";
import {collectSitesContext} from "./sites-context";
import {madridDailyWindow,expiresAtDailyBoundary,coreSourcesComplete,dailyRecord,validArchiveDate,validV3CloseTiming,type NativeAttempt,type NativeDaily} from "./sites-daily";
import type { DashboardData, HistoryPoint, SourceHealth, NativeSampleComparison, NativeSampleSignals } from "./types";

const REPORT_URL = "/api/export?format=json";
const STATE_KEY = "cyberdailylog/native/state-v1.json";
const LOCK_KEY = "cyberdailylog/native/refresh-lock-v1.json";
const FULL_TTL = 15 * 60_000;
const RETRY_TTL = 60_000;
const LOCK_TTL = 120_000;
const POLICY = "sites-daily-v3";
const COLLECTOR_VERSION = "sites-collector-5";
const ARCHIVE_PREFIX = "cyberdailylog/native/daily/";
const HISTORY_DAYS = 30;
const HISTORY_SOURCE = "canonical-archives-v2" as const;
const LEGACY_HISTORY_SOURCE = "canonical-archives-v1" as const;

type Stored = { data: DashboardData; expiresAt: number };
type BucketObject = { etag: string; size?: number; text?(): Promise<string>; json<T>(): Promise<T> };
// Storage keys are server-owned; archive reads accept only validated calendar days.
export type ReportBucket = {
  get(key: string): Promise<BucketObject | null>;
  put(key: string, value: string, options?: { onlyIf?: { etagDoesNotMatch?: string; etagMatches?: string } }): Promise<unknown | null>;
  delete(key: string): Promise<void>;
};

type Dependencies = { bucket: ReportBucket | null; collect?: () => Promise<OfficialBackupResult | null>; now?: () => number };
let memory: Stored | null = null;
let inFlight: Promise<DashboardData> | null = null;

function nvdRetryAt(health: SourceHealth[]) {
  const timestamp = Date.parse(health.find(row => row.source === "official_nvd_backup")?.retryAt ?? "");
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function failedHealth(at: string): SourceHealth[] {
  return ["nvd", "cisa", "epss"].map(source => ({
    source: `official_${source}_backup`, label: source.toUpperCase(), status: "failed", required: source !== "epss",
    durationMs: 0, itemsReceived: 0, itemsAccepted: 0, itemsRejected: 0, finishedAt: at, error: "Official source unavailable",
  }));
}

export function nativeDashboard(result: OfficialBackupResult | null, previous: DashboardData | null, now: number, storage: boolean): DashboardData {
  const at = new Date(now).toISOString();
  const health = result?.sourceHealth ?? failedHealth(at);
  const hasNew = !!result && (result.vulnerabilities.length > 0 || coreSourcesComplete(health));
  const items = hasNew ? result!.vulnerabilities : previous?.vulnerabilities ?? [];
  const allHealthy = hasNew && health.every(x => x.status === "healthy");
  const generatedAt = hasNew ? result!.generatedAt : previous?.generatedAt ?? "";
  const priority = items.filter(x => x.priorityScore >= 5 || x.knownExploited || x.cisaKev || x.knownRansomwareUse);
  const immediate = items.filter(x => x.cisaKev || x.knownExploited || x.knownRansomwareUse);
  const distribution = (["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"] as const).map((key, i) => ({
    key, label: key, count: items.filter(x => x.severity === key).length, color: ["#c9342f", "#f27622", "#e7ad24", "#1747d1", "#8b8d91"][i],
  }));
  const scoreBands = [[0,2.4],[2.5,4.9],[5,7.4],[7.5,8.9],[9,10]].map(([from,to]) => ({
    from, to, label: `${from}–${to}`, count: items.filter(x => x.priorityScore >= from && x.priorityScore <= to).length,
  }));
  // An observation is not a publication. The archive is the only history input.
  const history = previous?.history ?? [];
  const coreHealthy = hasNew && coreSourcesComplete(health);
  const error = !hasNew ? (previous?.generatedAt ? "No se pudo renovar la recopilación. Se conservan los datos anteriores con su fecha original." : "Todavía no hay una recopilación válida. Las fuentes no respondieron correctamente.")
    : !coreHealthy ? "El núcleo CISA/NVD no está completo; cierre no acreditado por este intento."
    : !allHealthy ? "Núcleo CISA/NVD completo; una o más fuentes opcionales no completaron la consulta." : null;
  const nextRefreshAt = Math.max(expiresAtDailyBoundary(now, hasNew && coreSourcesComplete(health) ? FULL_TTL : RETRY_TTL), nvdRetryAt(health));
  return {
    schemaVersion:1, project:"CyberDailyLog", generatedAt,
    coverageStart: hasNew ? result!.coverageStart : previous?.coverageStart ?? "",
    coverageEnd: hasNew ? result!.coverageEnd : previous?.coverageEnd ?? "",
    // Operational health is distinct from coverage: the native scope never claims the full legacy model.
    pipelineStatus:storage && coreHealthy && allHealthy ? "operational" : "degraded", dataMode:"sites-native", deliveryOrigin:"sites-native",
    deliveryChain:[{id:"sites-native", label:"Sites · official sources", role:"primary",status:hasNew ? "used" : "failed",url:"/api/intelligence",reason:error}],
    coverageConfidence: hasNew ? "medium" : "low", coverageState:hasNew ? "limited" : "insufficient",
    minimumPriority:5, assessed:items.length, aboveThreshold:priority.length, immediateAttentionCount:immediate.length,
    immediateAttention: `${immediate.length} item(s) with CISA KEV or exploitation signals.`, distribution, scoreBands,
    vulnerabilities:items, sourceHealth:health, history,
    humanContext:result?.analystBriefs?.[0]??null, communityPulse:result?.communitySignals?.[0]??null, analystBriefs:result?.analystBriefs??[], communitySignals:result?.communitySignals??[],
    repositoryUrl:"https://github.com/JimBLogic/CyberDailyLog", reportUrl:REPORT_URL,
    lastFetchAt:at, nextRefreshAt:new Date(nextRefreshAt).toISOString(),
    refreshIntervalMinutes:hasNew && coreSourcesComplete(health) ? 15 : 1,
    publicationReliability:null, ctiSummary:null,
    nativeRuntime:{policyVersion:POLICY,collectorVersion:COLLECTOR_VERSION,storage:storage ? "persistent" : "unavailable",lastAttemptAt:at,
      lastAttemptOutcome:!hasNew ? "failed" : allHealthy ? "collected" : "partial",
      lastError:error,runId:crypto.randomUUID(),historySource:previous?.nativeRuntime?.historySource,historyWindowEnd:previous?.nativeRuntime?.historyWindowEnd,historyReadComplete:previous?.nativeRuntime?.historyReadComplete,scope:"CISA KEV + paginated NVD (48h publication window) + EPSS (top 160) + SANS ISC + Hacker News. Native daily core: CISA/NVD; no GHSA or original Python CTI/SLO"},
  };
}

function validStored(value: unknown): value is Stored {
  if (!value || typeof value !== "object") return false;
  const v = value as Stored;
  const records=(rows:unknown)=>Array.isArray(rows)&&rows.every(row=>row&&typeof row==="object"&&!Array.isArray(row));
  // Malformed derived history is recovered separately; unusable snapshot or
  // source rows cannot be trusted as mutable state or cooldown evidence.
  return Number.isFinite(v.expiresAt) && v.data?.dataMode === "sites-native" && records(v.data.vulnerabilities) &&
    Array.isArray(v.data.history) && records(v.data.sourceHealth) && records(v.data.deliveryChain);
}

async function collectNativeSources():Promise<OfficialBackupResult|null> {
 const [official,context]=await Promise.all([collectOfficialSources(),collectSitesContext()]);
 if(!official)return null;
 return {...official,sourceHealth:[...official.sourceHealth,...context.sourceHealth],analystBriefs:context.analystBriefs,communitySignals:context.communitySignals};
}

async function currentLease(bucket:ReportBucket,token:string,now:()=>number,date?:string):Promise<boolean>{
  try{
    const active=await bucket.get(LOCK_KEY),value=active?await active.json<{token:string;expiresAt:number}>():null;
    const at=now();
    return value?.token===token&&Number.isFinite(value.expiresAt)&&value.expiresAt>at&&
      (date===undefined||madridDailyWindow(at).date===date);
  }catch{return false;}
}
async function persistState(bucket:ReportBucket,data:DashboardData,previousObject:BucketObject|null){
  const state:Stored={data,expiresAt:Date.parse(data.nextRefreshAt)};
  const saved=await bucket.put(STATE_KEY,JSON.stringify(state),{onlyIf:previousObject?{etagMatches:previousObject.etag}:{etagDoesNotMatch:"*"}});
  const readback=await bucket.get(STATE_KEY),stored=readback?await readback.json<Stored>():null;
  if(!saved||JSON.stringify(stored)!==JSON.stringify(state))throw Error("State verification failed");
}
export async function refreshSitesData({bucket, collect = collectNativeSources, now = Date.now}: Dependencies): Promise<DashboardData> {
  let previous: Stored | null = null;
  let previousObject:BucketObject|null=null;
  let corruptState=false;
  let storage = !!bucket;
  try {previousObject = await bucket?.get(STATE_KEY)??null;}catch{storage=false;}
  if(previousObject){
    // Successful retrieval establishes the revision for CAS. A malformed
    // body is not proof of missing storage, but cannot supply rate/cooldown
    // state: only an already-confirmed current v2 archive may repair it.
    try{
      const value:unknown=await previousObject.json();
      if(validStored(value))previous=value;else corruptState=true;
    }catch{corruptState=true;}
  }
  const initialNow=now(),initialWindow=madridDailyWindow(initialNow);
  if(previous&&(nvdRetryAt(previous.data.sourceHealth??[])>initialNow||
    previous.data.nativeRuntime?.policyVersion===POLICY&&previous.data.nativeRuntime.collectorVersion===COLLECTOR_VERSION&&previous.expiresAt>initialNow&&
    (!initialWindow.due||Date.parse(previous.data.lastFetchAt)>=Date.parse(initialWindow.scheduledFor)))){
    // Even the cooldown/TTL return must not present a mutable receipt as a
    // currently verified archive after known evidence loss.
    if(bucket&&claimsCompletedClose(previous.data,initialWindow.date)){
      const inspected=await inspectDailyArchive(bucket,initialWindow.date).catch(()=>null);
      if(!inspected?.archive||!sameCloseReceipt(previous.data.nativeDaily,inspected.archive.nativeDaily)||
         Date.parse(inspected.archive.nativeDaily!.publishedAt!)>initialNow+60_000)return archiveUnavailableView(previous.data,initialWindow.date,initialNow,'No se pudo confirmar el cierre diario existente');
    }
    return previous.data;
  }

  const token = crypto.randomUUID();
  const startedAt=new Date(now()).toISOString();
  let locked = false;
  if (bucket && storage) {
    try {
      const lockObject = await bucket.get(LOCK_KEY);
      const lock = lockObject ? await lockObject.json<{expiresAt:number}>() : null;
      if (!lock || lock.expiresAt <= now()) {
        locked = !!await bucket.put(LOCK_KEY, JSON.stringify({token, expiresAt:now()+LOCK_TTL}), {
          onlyIf:lockObject?{etagMatches:lockObject.etag}:{etagDoesNotMatch:"*"},
        });
      }
      if (!locked) {
        const data = previous?.data ?? nativeDashboard(null, null, now(), true);
        return {...data, nativeRuntime:{...data.nativeRuntime!, lastAttemptOutcome:"busy"},
          nextRefreshAt:new Date(now()+RETRY_TTL).toISOString(), refreshIntervalMinutes:1};
      }
    } catch { storage = false; }
  }
  // No durable storage means no cross-isolate rate control. Fail closed rather than hammer providers.
  if (!storage || !bucket) {
    const data = nativeDashboard(null, previous?.data ?? memory?.data ?? null, now(), false);
    data.nativeRuntime!.lastError = "Almacenamiento de Sites no disponible; recopilación detenida para evitar consultas sin control.";
    return data;
  }
  try {
    const recoveryDate=madridDailyWindow(now()).date;
    // A prior archive confirmation may have been interrupted after the
    // immutable put. On an ordinary eligible refresh, reconcile only the
    // exact archived stage before any provider query, never today's newly
    // collected rows as a substitute for the earlier publication.
    const recoveryInspection=await inspectDailyArchive(bucket,recoveryDate).catch(()=>null);
    const priorSnapshot=previous?.data??memory?.data??null;
    if(!recoveryInspection||recoveryInspection.integrity==='invalid'||
       recoveryInspection.archive&&Date.parse(recoveryInspection.archive.nativeDaily!.publishedAt!)>now()+60_000||
       recoveryInspection.integrity==='missing'&&claimsCompletedClose(priorSnapshot,recoveryDate)){
      const reason=!recoveryInspection?'No se pudo leer el archivo diario':recoveryInspection.integrity==='missing'?'Falta el archivo de un cierre previamente registrado':'Archivo diario inválido o temporalmente no verificable';
      return archiveUnavailableView(priorSnapshot,recoveryDate,now(),reason);
    }
    const recoveryArchive=recoveryInspection.archive;
    if(isV2Archive(recoveryArchive)){
      // Core archive validation establishes a publication, not that every
      // field is safe to reinstall as mutable dashboard state. Refuse an
      // unusable current snapshot rather than loop on invalid state writes.
      if(!validStored({data:recoveryArchive,expiresAt:Date.parse(recoveryArchive.nextRefreshAt)})){
        const data=nativeDashboard(null,previous?.data??memory?.data??null,now(),false);
        data.nativeRuntime!.lastError="El cierre archivado no permite recuperar un estado de Sites válido; recopilación detenida.";
        return data;
      }
      if(!await currentLease(bucket,token,now,recoveryDate)){
        const retained=previous?.data??nativeDashboard(null,null,now(),true);
        return {...retained,nativeRuntime:{...retained.nativeRuntime!,lastAttemptOutcome:"busy"}};
      }
      const sameState=sameCloseReceipt(previous?.data.nativeDaily,recoveryArchive.nativeDaily)&&previous?.data.nativeRuntime?.storage==="persistent";
      const repaired=!!recoveryArchive.nativeRuntime.longitudinalProof&&await recoverStagedCheckpoint(bucket,recoveryArchive,readDailyArchive);
      if(!sameState||repaired){
        // Preserve a newer verified live observation if only the derived
        // checkpoint needed repair. Otherwise restore the canonical close.
        const recovered={...(sameState?previous!.data:recoveryArchive)};
        recovered.nextRefreshAt=new Date(Math.max(expiresAtDailyBoundary(now(),FULL_TTL),nvdRetryAt(recovered.sourceHealth))).toISOString();
        if(!await currentLease(bucket,token,now,recoveryDate))return {...recovered,nativeRuntime:{...recovered.nativeRuntime!,lastAttemptOutcome:"busy"}};
        try{await persistState(bucket,recovered,previousObject);}catch{
          return {...recovered,pipelineStatus:"degraded",nativeRuntime:{...recovered.nativeRuntime!,storage:"unavailable",lastError:"No se pudo conservar el cierre recuperado en Sites."}};
        }
        return recovered;
      }
    }
    // A corrupt state without an independently confirmed current v2 close
    // cannot authorize upstream traffic: the prior retry policy is unknown.
    if(corruptState){
      const data=nativeDashboard(null,memory?.data??null,now(),false);
      data.nativeRuntime!.lastError="Estado de Sites ilegible; recopilación detenida hasta recuperar un cierre verificado.";
      return data;
    }
    // Recovery/archive reads may stall. Revalidate the lease and day just
    // before contacting providers; a stale recovery attempt cannot collect.
    if(!await currentLease(bucket,token,now,recoveryDate)){
      const retained=previous?.data??nativeDashboard(null,null,now(),true);
      return {...retained,nativeRuntime:{...retained.nativeRuntime!,lastAttemptOutcome:"busy"}};
    }
    let result: OfficialBackupResult | null = null;
    try { result = await collect(); } catch { /* retain original data timestamps */ }
    const data = nativeDashboard(result, previous?.data ?? null, now(), true);
    // Fence a late collector: it may not overwrite the successor after its lease expired.
    const active = await bucket.get(LOCK_KEY).catch(() => {storage = false; return null;});
    if (!storage) {
      data.nativeRuntime!.storage = "unavailable";
      data.pipelineStatus="degraded";
      data.nativeRuntime!.lastError = "La consulta terminó, pero no se pudo verificar el bloqueo de almacenamiento. El informe no se ha persistido.";
      return data;
    }
    const activeLock = active ? await active.json<{token:string;expiresAt:number}>().catch(()=>null) : null;
    if (activeLock?.token !== token || !(activeLock.expiresAt>now())) {
      const retained=previous?.data??nativeDashboard(null,null,now(),true);
      return {...retained,nativeRuntime:{...retained.nativeRuntime!,lastAttemptOutcome:'busy'}};
    }
    const window=madridDailyWindow(now());
    const archiveKey=`${ARCHIVE_PREFIX}${window.date}.json`;
    let archivedObject:BucketObject|null=null;let archived:DashboardData|null=null;
    try {archivedObject=await bucket.get(archiveKey);archived=archivedObject?await archivedObject.json<DashboardData>():null;}
    catch {
      data.nativeRuntime!.storage='unavailable';data.pipelineStatus='degraded';data.nativeRuntime!.lastError='No se pudo leer el archivo diario; cierre no confirmado.';return data;
    }
    if(archivedObject&&(!isValidDailyArchive(archived,window.date)||Date.parse(archived.nativeDaily!.publishedAt!)>now()+60_000)||
       !archivedObject&&(claimsCompletedClose(priorSnapshot,window.date)||claimsCompletedClose(recoveryArchive,window.date))){
      // A late competing read cannot authorize regeneration from fresh
      // observations using an older publication ID or receipt.
      return archiveUnavailableView(priorSnapshot??recoveryArchive,window.date,now(),'El archivo de un cierre existente no es verificable');
    }
    const observedDaily=previous?.data.nativeDaily?.date===window.date?previous.data.nativeDaily:null;
    const priorDaily=archived?.nativeDaily?.coreComplete&&!sameCloseReceipt(observedDaily??undefined,archived.nativeDaily)
      ?archived.nativeDaily:observedDaily??archived?.nativeDaily??null;
    const coreComplete=!!result&&coreSourcesComplete(result.sourceHealth);
    const attempt:NativeAttempt={run_id:data.nativeRuntime!.runId!,trigger:'http',started_at:startedAt,finished_at:new Date(now()).toISOString(),outcome:!result||!result.vulnerabilities.length&&!coreComplete?'failed':'partial',recovered_from:null,publication_id:null};
    const indexed = await indexedHistory(bucket, window.date, previous?.data ?? null, archived, true,false,now());
    applyHistory(data, indexed, window.date);
    // Legacy index reconciliation may take additional storage calls. Recheck the
    // lease before staging or writing any publication, not just before scanning.
    const fence=await bucket.get(LOCK_KEY).catch(()=>{storage=false;return null;});
    const fenceLock=fence?await fence.json<{token:string;expiresAt:number}>().catch(()=>null):null;
    if(!storage||fenceLock?.token!==token||!(fenceLock.expiresAt>now())) {
      const retained=previous?.data??nativeDashboard(null,null,now(),storage);
      return {...retained,pipelineStatus:storage?retained.pipelineStatus:'degraded',nativeRuntime:{...retained.nativeRuntime!,lastAttemptOutcome:'busy',
        ...(!storage?{storage:'unavailable' as const,lastError:'No se pudo verificar el bloqueo después de leer el histórico. Cierre no confirmado.'}:{})}};
    }
    // Only form a proposed daily publication after we have revalidated the write lease.
    data.nativeDaily=dailyRecord(priorDaily,attempt,coreComplete,now());
    if(window.due && startedAt<window.scheduledFor) data.nextRefreshAt=new Date(Math.max(now(),nvdRetryAt(data.sourceHealth))).toISOString();
    let verifiedNewArchive=false;
    if(data.nativeDaily.coreComplete && !archived?.nativeDaily?.coreComplete && !Boolean(isValidDailyArchive(data,window.date))){
      discardUnverifiedClose(data,window.date,window.due);
      data.pipelineStatus='degraded';data.nativeRuntime!.lastError='La muestra no concuerda con el cierre; no se archiva evidencia inválida.';
      data.nativeRuntime!.storage='unavailable';attempt.outcome='failed';attempt.publication_id=null;
    }
    if(data.nativeDaily.coreComplete && !archived?.nativeDaily?.coreComplete) {
      // Every new native close expects full evidence; an omitted observation
      // batch is explicitly incomplete, not a legacy sample-only publication.
      data.nativeRuntime!.longitudinalProjection="received-v1";
      data.nativeRuntime!.longitudinalProofVersion=2;
      if(result?.observations!==undefined&&data.nativeDaily.publicationId){
        const batch:Batch={schema:1,date:window.date,publicationId:data.nativeDaily.publicationId,generatedAt:data.generatedAt,
          scope:"received",rows:result.observations,sample:data.vulnerabilities.map(v=>v.id)};
        const proof=await stageObservationBatch(bucket,data,batch);
        if(proof)data.nativeRuntime!.longitudinalProof=proof;
      }
      // Include today's point in the new immutable snapshot only while staging a real publication.
      const point = archivePoint(data, window.date);
      if (point) data.history = mergeHistory(indexed.points, point, window.date);
      // The extra immutable staging work may outlive the lease or cross
      // Madrid midnight. A stale collector cannot confirm its orphan.
      if(!await currentLease(bucket,token,now,window.date)){
        const retained=previous?.data??nativeDashboard(null,null,now(),true);
        return {...retained,nativeRuntime:{...retained.nativeRuntime!,lastAttemptOutcome:"busy"}};
      }
      try {
        const saved=await bucket.put(archiveKey,JSON.stringify(data),{onlyIf:archivedObject?{etagMatches:archivedObject.etag}:{etagDoesNotMatch:'*'}});
        const confirmed=await bucket.get(archiveKey);
        const publication=confirmed?await confirmed.json<DashboardData>():null;
        if(!saved&&isValidDailyArchive(publication,window.date)&&publication.nativeDaily?.publicationId!==data.nativeDaily.publicationId){
          // Another immutable publication won. Its proof alone is authoritative;
          // never write this losing attempt to latest state or derived history.
          return {...publication,nativeRuntime:{...publication.nativeRuntime!,lastAttemptOutcome:"busy"}};
        }
        if(!saved||JSON.stringify(publication)!==JSON.stringify(data))throw Error('Archive verification failed');
        verifiedNewArchive=true;
        historyAuditCache.delete(bucket);
        // Clear only the local replay memo; other isolates recheck end-day
        // evidence before returning a cached projection.
        invalidateLongitudinalReplay(bucket);
      }catch {
        data.nativeRuntime!.storage='unavailable';
        data.nativeRuntime!.lastError='No se pudo confirmar el archivo diario. No se acredita un cierre persistido.';
        data.nativeDaily.coreComplete=false;data.nativeDaily.status='partial';data.nativeDaily.publishedAt=null;data.nativeDaily.publicationId=null;
        delete data.nativeRuntime!.longitudinalProjection;delete data.nativeRuntime!.longitudinalProofVersion;delete data.nativeRuntime!.longitudinalProof;
        // Never expose a staged observation as an archived publication after a failed write/readback.
        applyHistory(data, indexed, window.date);
        attempt.outcome='failed';attempt.publication_id=null;
      }
    }
    if(data.nativeRuntime?.storage==='unavailable') {data.pipelineStatus='degraded';data.nextRefreshAt=new Date(now()+RETRY_TTL).toISOString();data.refreshIntervalMinutes=1;}
    // State is CAS-bound to the initially observed revision as a second
    // fence; a lost lease or competing writer cannot overwrite its successor.
    if(!await currentLease(bucket,token,now,window.date)){
      const retained=previous?.data??nativeDashboard(null,null,now(),true);
      return {...retained,nativeRuntime:{...retained.nativeRuntime!,lastAttemptOutcome:"busy"}};
    }
    try {await persistState(bucket,data,previousObject);}
    catch {
      data.nativeRuntime!.storage = "unavailable";
      data.pipelineStatus = "degraded";
      data.nativeRuntime!.lastError = "La consulta terminó, pero no se pudo conservar en Sites.";
    }
    // Optional longitudinal evidence cannot block a verified core close.
    // Re-read the canonical reference; no newly collected rows can be copied
    // into an earlier archive, including after an ambiguous acknowledgement.
    if(verifiedNewArchive&&isV2Archive(data)&&data.nativeRuntime.longitudinalProof&&
       await currentLease(bucket,token,now,window.date)){
      await recoverStagedCheckpoint(bucket,data,readDailyArchive);
    }
    return data;
  } finally {
    if (locked) {
      const active = await bucket.get(LOCK_KEY).catch(() => null);
      const value = active ? await active.json<{token:string;expiresAt:number}>().catch(() => null) : null;
      // Never delete an expired lock. R2 delete itself has no conditional
      // lease operation; a later writer still relies on the archive/state CAS.
      if (value?.token === token && value.expiresAt>now()) await bucket.delete(LOCK_KEY).catch(() => {});
    }
  }
}

export function applySitesScope(data: DashboardData): DashboardData {
  const unported = [
    {source:"github_advisories",label:"GitHub Advisories · fuera del alcance independiente",required:false},
    ...(!data.sourceHealth.some(x=>x.source==='rss_sans_isc')?[{source:"rss_sans_isc",label:"SANS ISC · sin medición",required:false}]:[]),
    ...(!data.sourceHealth.some(x=>x.source==='hacker_news')?[{source:"hacker_news",label:"Hacker News · sin medición",required:false}]:[]),
  ];
  return {...data, pipelineStatus:nativePipelineStatus(data), sourceHealth:[...data.sourceHealth, ...unported.filter(row => !data.sourceHealth.some(x => x.source === row.source)).map(row => ({
    ...row, status:"unknown" as const, durationMs:0, itemsReceived:0, itemsAccepted:0, itemsRejected:0, finishedAt:"", error:"Not collected in the Sites-native phase",
  }))]};
}

export async function getSitesDashboardData(): Promise<DashboardData> {
  if (memory && memory.expiresAt > Date.now()) return memory.data;
  if (!inFlight) {
    inFlight = (async () => {
      const {env} = await import("cloudflare:workers");
      const bucket = (env as unknown as {BUCKET?: ReportBucket}).BUCKET ?? null;
      const raw = await refreshSitesData({bucket});
      // Cached legacy states returned by the updater get the same read-only projection.
      if(bucket && raw.nativeRuntime?.storage==='persistent' && raw.nativeRuntime.historySource!==HISTORY_SOURCE) {
        const date=madridDailyWindow().date;
        applyHistory(raw,await indexedHistory(bucket,date,raw),date);
      }
      const data = applySitesScope(raw);
      memory = {data, expiresAt:Math.min(Date.parse(data.nextRefreshAt), Date.now()+(data.nativeRuntime?.storage==='unavailable'?RETRY_TTL:FULL_TTL))};
      return data;
    })().finally(() => {inFlight = null;});
  }
  return inFlight;
}

export async function readSitesState(bucket:ReportBucket) {
 const object=await bucket.get(STATE_KEY);const value:unknown=object?await object.json():null;
 return validStored(value)?value.data:null;
}
type ArchiveInspection={archive:DashboardData|null;receipt:DashboardData|null;integrity:"missing"|"invalid"|"valid"};
async function inspectDailyArchive(bucket:ReportBucket,date:string):Promise<ArchiveInspection> {
 if(!validArchiveDate(date))return {archive:null,receipt:null,integrity:"missing"};
 const object=await bucket.get(`${ARCHIVE_PREFIX}${date}.json`);
 if(!object)return {archive:null,receipt:null,integrity:"missing"};
 try{
   const data=await object.json<DashboardData>();
   const receipt=validDailyReceipt(data,date)?data:null;
   const archive=receipt&&validArchiveSample(receipt)?receipt:null;
   return {archive,receipt,integrity:archive?"valid":"invalid"};
 }catch{return {archive:null,receipt:null,integrity:"invalid"};}
}
export async function readDailyArchive(bucket:ReportBucket,date:string) {
 return (await inspectDailyArchive(bucket,date)).archive;
}
function validDailyReceipt(data:DashboardData|null, date:string): data is DashboardData {
 const daily=data?.nativeDaily;
 if(data?.dataMode!=='sites-native'||daily?.date!==date||daily.coreComplete!==true||daily.status!=='complete'||
    (daily.policy!=='sites-daily-v2'&&daily.policy!=='sites-daily-v3')||
    typeof daily.publicationId!=='string'||!daily.publicationId||!Array.isArray(daily.attempts)||
    !Array.isArray(data.sourceHealth)||!data.sourceHealth.every(row=>row&&typeof row==='object')||
    !coreSourcesComplete(data.sourceHealth))return false;
 const scheduled=Date.parse(daily.scheduledFor),deadline=Date.parse(daily.deadlineAt),finished=Date.parse(daily.publishedAt??'');
 if(!Number.isFinite(scheduled)||!Number.isFinite(deadline)||!Number.isFinite(finished)||deadline<=scheduled||finished<scheduled||
    !daily.attempts.some(row=>{
      if(!row||row.outcome!=='published'||row.publication_id!==daily.publicationId||
         row.finished_at!==daily.publishedAt)return false;
      const started=Date.parse(row.started_at);
      return Number.isFinite(started)&&started>=scheduled&&finished>=started;
    }))return false;
 // A v3 receipt belongs to exactly one Madrid calendar day and policy
 // window. Older v2 editions retain their historical timing contract.
 if(daily.policy==='sites-daily-v3'&&(data.nativeRuntime?.policyVersion!==POLICY||!validV3CloseTiming(date,daily.scheduledFor,daily.deadlineAt,daily.publishedAt!)||
    !daily.attempts.every(row=>row&&typeof row==='object'&&!Array.isArray(row))||daily.attempts.filter(row=>row.outcome==='published').length!==1))return false;
 return true;
}

/** Native health excludes explicitly unmeasured channels (e.g. GHSA); coverage stays limited. */
export function nativePipelineStatus(data: DashboardData): DashboardData["pipelineStatus"] {
 const measured=data.sourceHealth.filter(row=>row.source!=="github_advisories"&&row.status!=="unknown");
 return data.nativeRuntime?.storage==="persistent"&&coreSourcesComplete(data.sourceHealth)&&
   measured.every(row=>row.status==="healthy")?"operational":"degraded";
}

function calendarDays(end:string):string[] {
 const base=Date.parse(`${end}T12:00:00Z`);
 return Array.from({length:HISTORY_DAYS},(_,i)=>new Date(base-(HISTORY_DAYS-1-i)*86400000).toISOString().slice(0,10));
}

function validHistoryCounts(point:Pick<HistoryPoint,"assessed"|"aboveThreshold"|"immediateAttention"|"critical"|"high">){
 const counts=[point.assessed,point.aboveThreshold,point.immediateAttention,point.critical,point.high];
 return counts.every(n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0)&&point.assessed<=160&&
   point.aboveThreshold<=point.assessed&&point.immediateAttention<=point.aboveThreshold&&point.critical+point.high<=point.assessed;
}
// Null is unobserved, zero is a measured value. Older sparse fixtures and
// records can omit an optional metric; neither omission nor null becomes 0.
function validOptionalScore(value:unknown,max:number){
 return value===undefined||value===null||typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=max;
}
/** Validate retained sample evidence without recomputing CVSS or priority. */
function validArchiveSample(data:DashboardData){
 // The current policy uses one worker clock for collection and publication;
 // later observations cannot be credited to a previously issued receipt.
 // Older v2 editions keep their historical timestamp semantics.
 if(data.nativeDaily?.policy==='sites-daily-v3'&&(typeof data.generatedAt!=='string'||
    !Number.isFinite(Date.parse(data.generatedAt))||Date.parse(data.generatedAt)>Date.parse(data.nativeDaily.publishedAt!)))return false;
 if(!Array.isArray(data.distribution)||!Array.isArray(data.vulnerabilities)||data.minimumPriority!==5||
    data.vulnerabilities.length!==data.assessed||data.assessed>160)return false;
 const keys=["CRITICAL","HIGH","MEDIUM","LOW","UNKNOWN"] as const;
 const ids=new Set<string>();let above=0,immediate=0;
 for(const row of data.vulnerabilities){
   if(!row||typeof row.id!=="string"||!/^CVE-\d{4}-\d{4,}$/.test(row.id)||ids.has(row.id)||!keys.includes(row.severity)||
      typeof row.priorityScore!=="number"||!Number.isFinite(row.priorityScore)||row.priorityScore<0||row.priorityScore>10||
      !validOptionalScore(row.cvssScore,10)||!validOptionalScore(row.epssScore,1)||!validOptionalScore(row.epssPercentile,1)||
      [row.knownExploited,row.cisaKev,row.knownRansomwareUse].some(value=>value!==undefined&&typeof value!=="boolean"))return false;
   ids.add(row.id);
   const flagged=row.knownExploited||row.cisaKev||row.knownRansomwareUse;
   if(flagged)immediate++;
   if(flagged||row.priorityScore>=data.minimumPriority)above++;
 }
 if(above!==data.aboveThreshold||immediate!==data.immediateAttentionCount)return false;
 // Counts refer to retained source categories (not recalculated CVSS).
 if(data.distribution.length!==keys.length)return false;
 for(const category of keys){
   const rows=data.distribution.filter(row=>row?.key===category);
   if(rows.length!==1||rows[0].count!==data.vulnerabilities.filter(row=>row.severity===category).length)return false;
 }
 return true;
}
function isValidDailyArchive(data:DashboardData|null,date:string):data is DashboardData{
 return validDailyReceipt(data,date)&&validArchiveSample(data);
}
/** The dated snapshot supplies counts directly. Its nested history is not authoritative. */
function archivePoint(data:DashboardData|null,date:string):HistoryPoint|null {
 if(!isValidDailyArchive(data,date))return null;
 const point={date,assessed:data.assessed,aboveThreshold:data.aboveThreshold,immediateAttention:data.immediateAttentionCount,
   critical:data.distribution.find(row=>row.key==='CRITICAL')!.count,high:data.distribution.find(row=>row.key==='HIGH')!.count,
   degraded:nativePipelineStatus(data)==='degraded',
   closure:{policy:data.nativeDaily!.policy, scheduledFor:data.nativeDaily!.scheduledFor, deadlineAt:data.nativeDaily!.deadlineAt,
     publishedAt:data.nativeDaily!.publishedAt!,publicationId:data.nativeDaily!.publicationId!}};
 return validHistoryCounts(point)?point:null;
}
/** Cached derived rows are not source evidence. Reject structurally invalid
 * indexes before merge can hide duplicate dates or impossible counts. */
function validCachedHistory(points:HistoryPoint[],end:string,source:typeof HISTORY_SOURCE|typeof LEGACY_HISTORY_SOURCE){
 if(!Array.isArray(points)||points.length>HISTORY_DAYS)return false;
 const allowed=new Set(calendarDays(end)),seen=new Set<string>(),publications=new Set<string>();
 for(const row of points){
   if(!row||!allowed.has(row.date)||seen.has(row.date)||!validHistoryCounts(row)||typeof row.degraded!=='boolean')return false;
   seen.add(row.date);
   const close=row.closure;
   if(close===undefined&&source===LEGACY_HISTORY_SOURCE)continue;
   if(!close||typeof close.publicationId!=='string'||!close.publicationId||publications.has(close.publicationId)||
      (close.policy!=='sites-daily-v2'&&close.policy!=='sites-daily-v3'))return false;
   const scheduled=Date.parse(close.scheduledFor),deadline=Date.parse(close.deadlineAt),finished=Date.parse(close.publishedAt);
   if(!Number.isFinite(scheduled)||!Number.isFinite(deadline)||!Number.isFinite(finished)||deadline<=scheduled||finished<scheduled)return false;
   if(close.policy==='sites-daily-v3'&&!validV3CloseTiming(row.date,close.scheduledFor,close.deadlineAt,close.publishedAt))return false;
   publications.add(close.publicationId);
 }
 return true;
}
function mergeHistory(points:HistoryPoint[],point:HistoryPoint|null,end:string) {
 const allowed=new Set(calendarDays(end));
 const merged=new Map(points.filter(row=>allowed.has(row.date)).map(row=>[row.date,row]));
 if(point&&allowed.has(point.date))merged.set(point.date,point);
 return Array.from(merged.values()).sort((a,b)=>a.date.localeCompare(b.date));
}

/** A receipt reused across dates cannot independently verify either row. */
function excludeDuplicatePublications(points:HistoryPoint[]){
 const publications=new Map<string,number>();
 for(const row of points)if(row.closure)publications.set(row.closure.publicationId,(publications.get(row.closure.publicationId)??0)+1);
 return points.filter(row=>!row.closure||publications.get(row.closure.publicationId)===1);
}

type HistoryIndex={points:HistoryPoint[];complete:boolean;today?:NativeDaily;todayRecord?:DashboardData};
// A bounded, coalesced history audit per date/isolated runtime. Ordinary
// reads of a valid stored index do not trigger a complete past-window scan.
const historyAuditCache=new WeakMap<ReportBucket,{date:string;expiresAt:number;index:Promise<HistoryIndex>}>();
async function archiveIndex(bucket:ReportBucket,dates:string[]):Promise<HistoryIndex> {
 let complete=true;const points:HistoryPoint[]=[];
 for(let i=0;i<dates.length;i+=5) {
   const batch=await Promise.all(dates.slice(i,i+5).map(async date=>{
     try {
       // Distinguish an absent archive from an existing but invalid record.
       const object=await bucket.get(`${ARCHIVE_PREFIX}${date}.json`);
       const record=object?await object.json<DashboardData>():null,point=archivePoint(record,date);
       if(object&&!point)complete=false;
       return point;
     }
     catch {complete=false;return null;}
   }));
   points.push(...batch.filter((point):point is HistoryPoint=>point!==null));
 }
 return {points,complete};
}
async function indexedHistory(bucket:ReportBucket,date:string,previous:DashboardData|null,today?:DashboardData|null,upgrade=false,verifyTiming=false,asOf?:number):Promise<HistoryIndex> {
 const dates=calendarDays(date),priorEnd=previous?.nativeRuntime?.historyWindowEnd;
 let prior:HistoryIndex;
 const source=previous?.nativeRuntime?.historySource;
 // v1 is a verified count-only index. Keep public reads inexpensive; obtain all
 // close timestamps once during the next normal collector, never via a page visit.
 const reusable=!verifyTiming&&(source===HISTORY_SOURCE||(!upgrade&&source===LEGACY_HISTORY_SOURCE));
 // The explicit reliability endpoint re-audits both index versions from
 // canonical archives, once per date/15 minutes per isolate. This catches
 // genuine late receipts and drift without adding a scan to normal reads.
 const warmed=historyAuditCache.get(bucket);
 if(warmed?.date===date&&warmed.expiresAt>Date.now()) {
   prior=await warmed.index;
 } else if(reusable&&previous?.nativeRuntime?.historyReadComplete===true&&
    priorEnd&&validArchiveDate(priorEnd)&&priorEnd<=date&&validCachedHistory(previous.history,priorEnd,source)) {
   const known=new Set(calendarDays(priorEnd));
   // Reuse certified points and certified absences in the old window; re-check only
   // uncovered dates and today, where the normal updater can still publish.
   const missing=dates.filter(day=>day!==date&&!known.has(day));
   const newRows=await archiveIndex(bucket,missing);
   prior={points:[...previous.history.filter(row=>row.date!==date&&dates.includes(row.date)),...newRows.points],complete:newRows.complete};
 } else {
   const checkedAt=Date.now();let cached=historyAuditCache.get(bucket);
   if(!cached||cached.date!==date||cached.expiresAt<=checkedAt) {
     const entry={date,expiresAt:checkedAt+FULL_TTL,index:archiveIndex(bucket,dates.filter(day=>day!==date))};
     // Keep a failed bounded audit visible for the retry interval, rather
     // than allowing a subsequent ordinary read to re-trust the old index
     // or trigger 29 historical reads on every request.
     entry.index=entry.index.then(result=>{if(!result.complete)entry.expiresAt=Math.min(entry.expiresAt,Date.now()+RETRY_TTL);return result;});
     cached=entry;historyAuditCache.set(bucket,cached);
   }
   prior=await cached.index;
 }
 try {
   const object=today===undefined?await bucket.get(`${ARCHIVE_PREFIX}${date}.json`):null;
   const canonicalToday=today===undefined?(object?await object.json<DashboardData>():null):today;
   const verified=isValidDailyArchive(canonicalToday,date)&&(asOf===undefined||Date.parse(canonicalToday.nativeDaily!.publishedAt!)<=asOf+60_000);
   const point=verified?archivePoint(canonicalToday,date):null;
   const merged=mergeHistory(prior.points,point,date);
   // Two distinct dates using the same receipt cannot both earn history
   // credit; exclude the ambiguous rows while retaining unrelated evidence.
   const points=excludeDuplicatePublications(merged);
   const unique=points.length===merged.length;
   const verifiedToday=verified&&points.some(row=>row.date===date);
   // A usable canonical close needs both a valid receipt and exact retained
   // sample totals. Invalid or ambiguous history evidence is not credited. A
   // direct single-date health read does not run this cross-date audit.
   return {points,complete:prior.complete&&unique&&(!(object||canonicalToday)||!!point),today:verifiedToday?canonicalToday!.nativeDaily:undefined,todayRecord:verifiedToday?canonicalToday!:undefined};
 } catch {return {points:excludeDuplicatePublications(mergeHistory(prior.points,null,date)),complete:false};}
}
function applyHistory(data:DashboardData,index:HistoryIndex,date:string) {
 data.history=index.points;
 if(data.nativeRuntime) {
   data.nativeRuntime.historySource=index.complete?(index.points.every(row=>row.closure)?HISTORY_SOURCE:LEGACY_HISTORY_SOURCE):undefined;
   data.nativeRuntime.historyWindowEnd=date;
   data.nativeRuntime.historyReadComplete=index.complete;
 }
}

/** Compare immutable daily samples only. A CVE entering the bounded sample is
 * not necessarily newly published, and a CVE leaving is not necessarily fixed. */
export function compareNativeSamples(current:DashboardData,previous:DashboardData):NativeSampleComparison|null {
 const currentDate=current.nativeDaily?.date,previousDate=previous.nativeDaily?.date;
 if(!currentDate||!previousDate||!validArchiveDate(currentDate)||!validArchiveDate(previousDate)||currentDate<=previousDate||
    !isValidDailyArchive(current,currentDate)||!isValidDailyArchive(previous,previousDate))return null;
 function inventory(data: DashboardData) {
   if (!Array.isArray(data.vulnerabilities) || data.vulnerabilities.length !== data.assessed ||
       data.assessed > 160 || data.minimumPriority !== 5) return null;
   const items = new Map<string, NativeSampleSignals>();
   let above = 0, immediate = 0;
   for (const item of data.vulnerabilities) {
     if (!item || typeof item.id !== "string" || !/^CVE-\d{4}-\d{4,}$/.test(item.id) || items.has(item.id)) return null;
     const {id, priorityScore, cvssScore, epssScore, cisaKev, knownExploited, knownRansomwareUse} = item;
     if (!Number.isFinite(priorityScore) || priorityScore < 0 || priorityScore > 10 ||
         (cvssScore !== null && (!Number.isFinite(cvssScore) || cvssScore < 0 || cvssScore > 10)) ||
         (epssScore !== null && (!Number.isFinite(epssScore) || epssScore < 0 || epssScore > 1)) ||
         typeof cisaKev !== "boolean" || typeof knownExploited !== "boolean" ||
         typeof knownRansomwareUse !== "boolean") return null;
     const flagged = cisaKev || knownExploited || knownRansomwareUse;
     if (flagged) immediate++;
     if (flagged || priorityScore >= data.minimumPriority) above++;
     items.set(id, {priorityScore, cvssScore, epssScore, cisaKev, knownExploited, knownRansomwareUse});
   }
   return above === data.aboveThreshold && immediate === data.immediateAttentionCount ? items : null;
 }
 const a = inventory(previous), b = inventory(current);
 if (!a || !b) return null;
 let retained = 0, changedPriority = 0, changedEvidence = 0;
 const changes: NonNullable<NativeSampleComparison["changes"]> = [];
 // Preserve the current archive's triage order. A change in availability
 // (including null to zero) is evidence, even when the score is unchanged.
 for (const [id, after] of Array.from(b)) {
   const before = a.get(id);
   if (!before) continue;
   retained++;
   const priority = before.priorityScore !== after.priorityScore;
   const evidence = before.cvssScore !== after.cvssScore || before.epssScore !== after.epssScore ||
     before.cisaKev !== after.cisaKev || before.knownExploited !== after.knownExploited ||
     before.knownRansomwareUse !== after.knownRansomwareUse;
   if (priority) changedPriority++;
   if (evidence) changedEvidence++;
   if (priority || evidence) changes.push({id, before, after});
 }
 return {basis:"verified-daily-samples",previousDate,currentDate,previousCount:a.size,currentCount:b.size,
   entered:b.size-retained,left:a.size-retained,retained,changedPriority,changedEvidence,changes};
}

const sampleComparisonCache=new WeakMap<ReportBucket,{key:string;expiresAt:number;result:Promise<NativeSampleComparison|null>}>();
async function indexedSampleComparison(bucket:ReportBucket,index:HistoryIndex) {
 const current=index.todayRecord;
 const prior=index.points.filter(point=>point.date<(current?.nativeDaily?.date??"")).at(-1);
 if(!current||!prior)return null;
 const key=`${current.nativeDaily!.publicationId}:${prior.date}:${prior.closure?.publicationId??"count-only"}`;
 const now=Date.now(),cached=sampleComparisonCache.get(bucket);
 if(cached?.key===key&&cached.expiresAt>now)return cached.result;
 // Exactly one prior archive read, coalesced per immutable pair. No provider
 // calls, writes or backfill on the presentation path.
 const result=(async()=>{
   try{const before=await readDailyArchive(bucket,prior.date);return before?compareNativeSamples(current,before):null;}
   catch{return null;}
 })();
 sampleComparisonCache.set(bucket,{key,expiresAt:now+FULL_TTL,result});
 return result;
}

export async function sitesHealth(bucket:ReportBucket,now=Date.now()) {
 const data=await readSitesState(bucket);const window=madridDailyWindow(now);
 const inspection=await inspectDailyArchive(bucket,window.date);
 const archive=inspection.archive;
 const receipt=inspection.receipt?.nativeDaily;
 const receiptValid=receipt?.policy===POLICY&&validV3CloseTiming(window.date,receipt.scheduledFor,receipt.deadlineAt,receipt.publishedAt!)&&
   Date.parse(receipt.publishedAt!)<=now+60_000;
 const closed=!!archive&&receiptValid;
 const archiveIntegrity=inspection.integrity==='missing'?'missing':closed?'valid':'invalid';
 return {service:'cyberdailylog',policy:POLICY,checkedAt:new Date(now).toISOString(),status:!data?'UNAVAILABLE':!window.due?'WAITING':closed?'CURRENT':'DEGRADED',
   persistence:{status:data?'ready':'empty',snapshotReadable:!!data},generatedAt:data?.generatedAt??null,
   daily:{...window,coreComplete:closed,receiptValid:!!receiptValid,archiveIntegrity,publicationId:closed?archive!.nativeDaily!.publicationId:null,publishedAt:closed?archive!.nativeDaily!.publishedAt:null,
     archiveUrl:closed?`/api/daily?date=${window.date}`:null,
     metrics:{scope:'today-only, native policy',expectedPublications:window.due?1:0,confirmedPublications:closed?1:0,
       withinDeadline:closed?Date.parse(archive!.nativeDaily!.publishedAt!)<=Date.parse(window.deadlineAt):null,
       lagSeconds:closed?(Date.parse(archive!.nativeDaily!.publishedAt!)-Date.parse(window.scheduledFor))/1000:null,
       observedAttempts:data?.nativeDaily?.date===window.date?data.nativeDaily.attempts.length:0,
       recoverySeconds:closed?archive!.nativeDaily!.recoverySeconds:null},scope:'Native daily core = complete CISA KEV and NVD; excludes GHSA and historical Python SLO'},
   operational:{sourceStatus:data?nativePipelineStatus(data):'unavailable',coreSourcesComplete:!!data&&coreSourcesComplete(data.sourceHealth),
     optionalFailed:data?.sourceHealth.filter(row=>!row.required&&['failed','degraded'].includes(row.status)).map(row=>row.source)??[],
     coverageState:data?.coverageState??'insufficient'},
   sources:data?.sourceHealth??[],lastAttempt:data?.nativeRuntime??null,attempts:data?.nativeDaily?.attempts??[]};
}


/** Compare exact identity and policy with equivalent ISO instant spellings. */
function sameCloseReceipt(left:NativeDaily|undefined,right:NativeDaily|undefined){
 if(!left||!right||left.coreComplete!==true||right.coreComplete!==true||left.status!=="complete"||right.status!=="complete"||
    left.date!==right.date||left.policy!==right.policy||!left.publicationId||left.publicationId!==right.publicationId)return false;
 return (["scheduledFor","deadlineAt","publishedAt"] as const).every(field=>{
   const time=Date.parse(left[field]??"");return Number.isFinite(time)&&time===Date.parse(right[field]??"");
 });
}
function claimsCompletedClose(data:DashboardData|null,date:string){
 const daily=data?.nativeDaily;
 return !!daily&&daily.date===date&&(daily.coreComplete===true||daily.status==="complete"||!!daily.publicationId||!!daily.publishedAt);
}
/** Mutable same-day state cannot substitute for a usable canonical archive. */
function discardUnverifiedClose(data:DashboardData,date:string,due:boolean){
 const daily=data.nativeDaily;
 if(!daily||!claimsCompletedClose(data,date))return;
 data.nativeDaily={...daily,coreComplete:false,status:due?'partial':'waiting',publicationId:null,publishedAt:null,recoverySeconds:null};
 data.history=data.history.filter(row=>row?.date!==date);
 if(data.nativeRuntime){
   delete data.nativeRuntime.longitudinalProjection;
   delete data.nativeRuntime.longitudinalProofVersion;
   delete data.nativeRuntime.longitudinalProof;
   data.nativeRuntime.historyReadComplete=false;delete data.nativeRuntime.historySource;
 }
}
function archiveUnavailableView(retained:DashboardData|null,date:string,now:number,reason:string):DashboardData{
 const raw=retained??nativeDashboard(null,null,now,false);
 const data={...raw,nativeRuntime:raw.nativeRuntime?{...raw.nativeRuntime}:undefined};
 discardUnverifiedClose(data,date,madridDailyWindow(now).due);
 return {...data,pipelineStatus:'degraded',nativeRuntime:{...(data.nativeRuntime??nativeDashboard(null,null,now,false).nativeRuntime!),storage:'unavailable',
   lastError:reason+'; recopilación detenida para preservar evidencia.'}};
}

/** Read-only presentation: cache expiry never grants permission to collect. */
export async function readPersistedDashboard({bucket, now = Date.now,verifyTiming=false,includeComparison=true}: Pick<Dependencies, "bucket" | "now">&{verifyTiming?:boolean;includeComparison?:boolean}): Promise<DashboardData> {
  let storage = !!bucket;
  try {
    const data = bucket ? await readSitesState(bucket) : null;
    if (data && bucket) {
      const projected={...data,nativeRuntime:data.nativeRuntime?{...data.nativeRuntime}:undefined,deliveryChain:data.deliveryChain.map(row =>
        row.url === "/api/intelligence" ? {...row, url:"/api/dashboard"} : row)};
      const checkedAt=now(),window=madridDailyWindow(checkedAt),date=window.date;
      const history=await indexedHistory(bucket,date,data,undefined,verifyTiming,verifyTiming,checkedAt);
      applyHistory(projected,history,date);
      // A publication can survive a failed latest-state write. Reconcile only
      // the close metadata from the actual archive; never relabel the CVE snapshot.
      if(history.today&&(!projected.nativeDaily?.coreComplete||projected.nativeDaily.date!==date||
        projected.nativeDaily.publicationId!==history.today.publicationId||projected.nativeDaily.publishedAt!==history.today.publishedAt||
        projected.nativeDaily.scheduledFor!==history.today.scheduledFor||projected.nativeDaily.deadlineAt!==history.today.deadlineAt||
        projected.nativeDaily.status!==history.today.status||projected.nativeDaily.policy!==history.today.policy||
        projected.nativeDaily.recoverySeconds!==history.today.recoverySeconds)) {
        projected.nativeDaily=history.today;
      } else if(!history.today){
        discardUnverifiedClose(projected,date,window.due);
      }
      const comparison=includeComparison?await indexedSampleComparison(bucket,history):null;
      projected.nativeSampleComparison=comparison??undefined;
      return applySitesScope(projected);
    }
  } catch { storage = false; }
  const data = nativeDashboard(null, null, now(), storage);
  const reason = storage
    ? "Todavía no hay una recopilación guardada. La lectura del panel no inicia consultas a proveedores."
    : "No se pudo leer el almacenamiento de Sites. La lectura del panel no inicia consultas a proveedores.";
  return applySitesScope({...data, lastFetchAt:"",
    sourceHealth:data.sourceHealth.map(row => ({...row,status:"unknown" as const,finishedAt:"",error:reason})),
    deliveryChain:data.deliveryChain.map(row => ({...row,url:"/api/dashboard",reason})),
    nativeRuntime:{...data.nativeRuntime!,lastAttemptAt:"",lastAttemptOutcome:"not-attempted",runId:null,lastError:reason}});
}

export async function readSitesDashboardData(): Promise<DashboardData> {
  let bucket: ReportBucket | null = null;
  try {
    const {env} = await import("cloudflare:workers");
    bucket = (env as unknown as {BUCKET?:ReportBucket}).BUCKET ?? null;
  } catch { /* A missing runtime binding is unavailable data, not permission to collect. */ }
  return readPersistedDashboard({bucket});
}
