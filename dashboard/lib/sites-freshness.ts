import type { DashboardData } from "./types";
import { madridDailyWindow, validArchiveDate, validV3CloseTiming } from "./sites-daily";

/** The public view must match the immutable archive, not only mutable state. */
export function verifiedNativeClose(data:DashboardData, now?:number|null) {
  const d=data.nativeDaily;
  if(d?.coreComplete!==true||d.status!=="complete"||typeof d.date!=="string"||!validArchiveDate(d.date)||
    typeof d.publicationId!=="string"||!d.publicationId.trim()||!d.publishedAt||
    !["sites-daily-v2","sites-daily-v3"].includes(d.policy))return false;
  const scheduled=Date.parse(d.scheduledFor),deadline=Date.parse(d.deadlineAt),published=Date.parse(d.publishedAt);
  if(![scheduled,deadline,published].every(Number.isFinite)||deadline<=scheduled||published<scheduled)return false;
  if(typeof now==="number"&&Number.isFinite(now)&&published>now+60_000)return false;
  if(d.policy==="sites-daily-v3"&&!validV3CloseTiming(d.date,d.scheduledFor,d.deadlineAt,d.publishedAt))return false;
  if(!Array.isArray(data.history))return false;
  const rows=data.history.filter(row=>row?.date===d.date);
  const c=rows.length===1?rows[0].closure:null;
  return !!c&&c.publicationId===d.publicationId&&Date.parse(c.publishedAt)===Date.parse(d.publishedAt)&&
    c.policy===d.policy&&Date.parse(c.scheduledFor)===Date.parse(d.scheduledFor)&&Date.parse(c.deadlineAt)===Date.parse(d.deadlineAt);
}

/** A fresh observation is distinct from a persisted daily publication. */
export function sitesFreshness(data: DashboardData, now: number) {
  const generated = Date.parse(data.generatedAt);
  if (!Number.isFinite(generated)||!Number.isFinite(now)) return "unavailable";
  if (now - generated > 36 * 3_600_000 || generated > now + 60_000) return "stale";
  if (data.nativeRuntime?.storage !== "persistent" || data.nativeRuntime?.lastAttemptOutcome === "failed") return "failed";
  const window = madridDailyWindow(now);
  const daily = data.nativeDaily;
  const published = Date.parse(daily?.publishedAt ?? "");
  if (window.due && !(daily?.date === window.date && daily.policy === "sites-daily-v3" && verifiedNativeClose(data,now) &&
    published >= Date.parse(window.scheduledFor) && published <= now + 60_000)) return "pending";
  if(window.due&&generated<Date.parse(window.scheduledFor))return "stale";
  return "current";
}

export function sitesCollectedAt(value: string, language: "es" | "en") {
  const at = Date.parse(value);
  if (!Number.isFinite(at)) return "—";
  return new Intl.DateTimeFormat(language === "es" ? "es-ES" : "en-GB", {
    timeZone: "Europe/Madrid", day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date(at));
}
