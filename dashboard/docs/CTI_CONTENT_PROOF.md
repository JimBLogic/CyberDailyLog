# CTI content integrity: what the digest proves

[Español](CTI_CONTENT_PROOF.es.md) · [Continuity and historical scope](CTI_CONTINUITY.md)

## Simple · 1 minute

CyberDailyLog preserves separately two kinds of evidence: the daily report and the observations used to follow its CVEs through time. A cryptographic content commitment is a fingerprint of a specific normalised observation batch. Comparing the archived commitment with a newly computed fingerprint detects a content mismatch, even when counts and the displayed selection still agree.

**A verified fingerprint is not a verified vulnerability.** It does not certify the original source's accuracy, the existence of an exploit, remediation, all CVEs worldwide, or that a scheduler ran. The daily close, source health, longitudinal continuity and content integrity remain separate questions.

| What you see | How to interpret it |
| --- | --- |
| Verified daily close | The dated report has a confirmed archived publication. |
| Verified content commitment | The corresponding normalised observation batch matches the committed contents within the project's trust boundary. |
| Legacy received evidence | The older edition has its original binding checks, not a retroactive cryptographic content commitment. |
| Incomplete continuity or reconciliation required | Some evidence is missing, unverified or not yet incorporated. Retained evidence does not establish a complete timeline. |
| Missing/invalid counters at zero | None detected in the inspected scope; not proof that all older archives or expected files were available. |

## Advanced · verify the boundaries

```mermaid
flowchart TD
  A["Received source observations"] --> B["Normalised observation batch"]
  B --> C["SHA-256 content fingerprint"]
  B --> E["Create-once stage in one of 3 date slots"]
  C --> E
  E -->|Exact stage or reserved ambiguous attempt| D["Immutable archive with direct stage reference"]
  E -->|Unavailable| L["Daily archive without proof descriptor"]
  L --> I["Independent daily archive readback"]
  L --> H["Retain verified evidence; disclose incomplete continuity"]
  D --> F{"Recomputed fingerprint matches?"}
  E --> F
  F -->|Yes| G["Eligible for continuity checks"]
  F -->|No or missing| H["Retain verified evidence; disclose incomplete continuity"]
  D --> I
  J["Legacy edition without content commitment"] --> K["Preserve original evidence; no retroactive proof"]
```

The fingerprint must bind the defined normalised observation content, including records outside the displayed sample. A content substitution that keeps the same CVE count and selected 160 records must not count as a verified new longitudinal batch. The implementation and its tests define exact serialization and accepted fields; the diagram is conceptual, not a vendor attestation or external timestamp.

SHA-256 is a message digest, not a signature. See [NIST's Secure Hash Standard (FIPS 180-4)](https://csrc.nist.gov/pubs/fips/180-4/upd1/final). Its meaning here depends on preserving and trusting the independently read original archive commitment. It cannot authenticate upstream provider identity or prove an accurate original collection; a party able to replace both the trusted archive commitment and associated content is outside this integrity boundary. Source provenance and official advisory links must still be reviewed.

### Inspect the commitment of one dated edition

The existing read-only `/api/daily?date=YYYY-MM-DD` payload is the archived report, not a new collection. New editions use the exact pair `nativeRuntime.longitudinalProjection = "received-v1"` and `nativeRuntime.longitudinalProofVersion = 2`. The projection marker deliberately remains the expected-evidence compatibility lane; the numeric proof version distinguishes the new content commitment. When a safe slot has been identified for a valid batch, `nativeRuntime.longitudinalProof` identifies the confirmed or intended stage directly:

```ts
{
  slot: 0 | 1 | 2;
  batch: {
    schema: 1;
    algorithm: "SHA-256";
    digest: string;      // 64 hex characters
    byteLength: number;  // UTF-8 bytes
  };
}
```

The three version identifiers have different jobs: `received-v1` declares that full received evidence is expected, `longitudinalProofVersion = 2` selects the new proof and storage protocol, and `batch.schema = 1` is the canonical batch encoding version, not a legacy-proof assertion. A version-2 reader never accepts the old per-date v1 sidecar as a substitute.

This is an explanatory type shape, not genuine publication evidence. The commitment covers the whole batch; it is not a per-CVE Merkle inclusion proof. An authorised verifier with the original bytes can compare them with the public descriptor; it is not a public raw batch export or automatic source-authenticity verification. The digest covers the exact canonical batch text, binding date, publication identity, generation time, ordered selected IDs, and all ordered normalised observations and their values, including those outside the display sample. The expected byte length and SHA-256 must both match. That exact version pair without a proof descriptor or retained stage indicates missing expected evidence, not an empty observation batch. An incompatible marker/version/descriptor combination, malformed descriptor, unreadable stage or content mismatch is invalid evidence. Both make continuity incomplete.

To reproduce the fingerprint, do not hash arbitrary JSON. Canonical serialization fixes batch property order (`schema`, `date`, `publicationId`, `generatedAt`, `scope`, `rows`, `sample`) and row property order (`id`, `nvd`, `kev`, `ransomware`, `cvss`, `cvssVersion`, `epss`, `withdrawn`, `modifiedAt`), preserves array order and rejects extra fields. Exact stored text must be canonical, without duplicate keys, alternate spacing or numeric spellings. The batch limit is 2 MiB of UTF-8 bytes. The domain-separated digest is `SHA-256(UTF8("CyberDailyLog/native-received-batch/v1" + NUL) || UTF8(canonical_text))`; `NUL` is a zero byte and `||` is concatenation. `byteLength` measures only canonical text bytes, excluding the domain prefix.

Each date has at most three immutable staging slots (`0`, `1`, `2`), or at most 6 MiB of staged payload per date (3 × 2 MiB). This is not a total retention limit or a demonstrated garbage-collection policy. The stage write and readback are attempted before canonical archive creation; no second evidence copy is necessary. If the write outcome is ambiguous, the archive may refer to the intended commitment in that same reserved slot, but subsequent exact readback must prove the stage before longitudinal credit is given. Only a definitely rejected conditional create permits another slot; a negative or ambiguous read is not permission to consume more slots. A stage without an archive that references it does not count as a verified publication. If a valid batch cannot be prepared, observations are omitted or the slots are exhausted, no descriptor is invented. The daily close may remain independent and valid while complete longitudinal evidence receives no credit. An older `received-v1` archive with neither the proof version nor a descriptor remains readable under its original publication, sample and source-count binding checks, but lacks this content commitment. No old archive is retroactively rewritten.

**Rollback boundary:** A distinct `received-v2` marker was rejected during candidate testing because the compiled v76 reader could interpret it as legacy sample-only evidence with complete continuity. The revised marker/version pair deliberately directs v76 to its old expected-sidecar lane: the new stage is not a v1 sidecar and no v1 sidecar is written for a v2 proof. The intended safe downgrade is incomplete continuity with no credit for the new detailed batch, even when a prior derived checkpoint remains available. The candidate must rerun the predecessor-reader regression before release; the abandoned marker was never published.

The implementation relies on conditional create-once writes and readback using the R2 Worker binding. Cloudflare documents [conditional writes in its Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) and its [strong-consistency and create-once model](https://developers.cloudflare.com/r2/reference/consistency/). Those guarantees are per object; this is not a transactional multi-object store. In-flight writes with unknown outcomes and interruptions still require exact readback, not an assumed successful stage or deletion/replacement of conflicting evidence.

Before any new provider collection, an ordinary eligible updater holding the existing lease may restore core state from the exact canonical archive, independently of missing detailed evidence, and derive or repair the longitudinal checkpoint only from the matching committed stage. A corrupt latest-state body may be repaired only from a valid current archive with proof version 2. If latest-state storage retrieval fails, or the state is corrupt without a trustworthy current archive, the updater fails closed without contacting providers. The public `/api/daily`, `/api/longitudinal`, `/api/health`, `/api/dashboard` and `/api/reliability` GET endpoints remain read-only. `/api/intelligence` remains the existing controlled updater and must not be used as a read-only smoke test.

The longitudinal API retains its existing `complete`, `missingExpectedSidecars`, `invalidSidecars`, `continuityGaps`, `pendingCloses` and `reconciliationRequired` meanings. A zero missing/invalid count is not an assertion that all historical editions used proof version 2, and no aggregate status certifies all legacy rows cryptographically. When reusing a bounded replay, the reader rechecks the requested end date and, if earlier, the latest observed proof-version-2 edition. A changed publication reference or proof outcome invalidates that cached projection. Earlier dates may remain cached for up to 15 minutes; this is not a continuous audit of every historical file.

### Preserve the three evidence strata

- **Current committed received observations:** a successful match makes the exact batch eligible for continuity validation. It does not turn a bounded NVD publication window, CISA list or limited EPSS enrichment into an exhaustive source inventory.
- **Earlier native observations:** pre-commitment editions retain their actual original validation scope. Do not generate a hash today and present it as a commitment that existed at the time of collection.
- **Historical Python index:** its 80,525 retained first-observation IDs remain separate from native ledger counts, scoring and content proofs. No recovered historical observation is invented.

For example, the verified edition of 31 December 2026 closed at 05:05 Madrid time. Its longitudinal state spans 30 November–31 December: 28 observed closes, three full-received and 25 sample-only; four unresolved interior gaps. The recorded state contains 6,634 distinct observed CVEs, 8,313 change events, 2,768 sample exits and 10 sample returns; these counts do not certify the full CVE universe. The new proof does not fill those gaps, alter any historical timestamps or certify old sidecars retroactively. A current complete daily closure can coexist with incomplete longitudinal continuity.

### Verification checklist

Use deterministic offline fixtures: same sample and counts but changed off-sample value; altered identity or metadata; duplicate/malformed records; absent or invalid expected evidence; unchanged exact content; interrupted persistence and retry; and pre-commitment legacy data. A mismatch must never silently become full received proof. The public readback does not trigger collection or rewrite older archives. A cryptographic match alone does not override the continuity gate. A natural scheduled collection is needed to observe the new commitment on genuine newly received records; synthetic tests and a read-only deployment do not prove that operational outcome.
