/**
 * Explicit release-only compatibility: retain bounded, manifest-declared
 * immutable assets from one or two independently verified public builds.
 * No download, archive extraction, server code, HTML or manifest mutation.
 */
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const maxFiles = 64;
const maxBytes = 2 * 1024 * 1024;
const hash = data => createHash('sha256').update(data).digest('hex');
const immutablePath = /^assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]{8,}\.(?:js|mjs|css|woff2?|ttf|otf|svg|png|jpe?g|webp|avif|gif|ico)$/;

function safeAssetPath(value) {
  if (typeof value !== 'string' || !immutablePath.test(value) || value.includes('..')) {
    throw new Error('Invalid manifest asset path');
  }
  return value;
}

async function requireKind(path, kind, allowAbsent = false) {
  let st;
  try { st = await lstat(path); }
  catch (error) {
    if (allowAbsent && error.code === 'ENOENT') return null;
    throw error;
  }
  if (st.isSymbolicLink() || !st[kind]()) {
    throw new Error('Expected regular non-symlink ' + (kind === 'isDirectory' ? 'directory' : 'file'));
  }
  return st;
}

function manifestPaths(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) || Object.keys(manifest).length === 0) {
    throw new Error('Invalid or empty Vite client manifest');
  }
  const paths = new Set();
  for (const [key, record] of Object.entries(manifest)) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      throw new Error('Invalid Vite manifest record');
    }
    paths.add(safeAssetPath(record.file));
    for (const field of ['css', 'assets', 'imports', 'dynamicImports']) {
      const entries = record[field] ?? [];
      if (!Array.isArray(entries)) throw new Error('Invalid Vite manifest array: ' + field);
      for (const entry of entries) {
        if (field === 'css' || field === 'assets') paths.add(safeAssetPath(entry));
        else if (typeof entry !== 'string' || !Object.hasOwn(manifest, entry)) {
          throw new Error('Missing Vite manifest dependency for ' + key);
        }
      }
    }
  }
  return [...paths].sort();
}

async function loadClient(dir) {
  const root = resolve(dir);
  await requireKind(root, 'isDirectory');
  await requireKind(join(root, '.vite'), 'isDirectory');
  await requireKind(join(root, 'assets'), 'isDirectory');
  const manifestPath = join(root, '.vite', 'manifest.json');
  await requireKind(manifestPath, 'isFile');
  const bytes = await readFile(manifestPath);
  const manifest = JSON.parse(bytes.toString('utf8'));
  const assets = new Map();
  for (const path of manifestPaths(manifest)) {
    const source = join(root, path);
    await requireKind(source, 'isFile');
    const data = await readFile(source);
    assets.set(path, { data, sha256: hash(data) });
  }
  // Vite can emit CSS/fonts absent from this manifest; refuse to guess
  // their dependency graph. Every asset in a predecessor must be checked.
  const unlisted = new Map();
  for (const name of (await readdir(join(root,'assets'))).sort()) {
    const path = safeAssetPath('assets/' + name);
    if (assets.has(path)) continue;
    const source = join(root,path);
    await requireKind(source,'isFile');
    const data = await readFile(source);
    unlisted.set(path,{data,sha256:hash(data)});
  }
  return { root, manifestSha256: hash(bytes), assets, unlisted };
}

/** Preflights all predecessor manifests, files, collisions and caps before any write. */
export async function retainClientAssets(currentDir, precedingDirs) {
  if (!Array.isArray(precedingDirs) || precedingDirs.length < 1 || precedingDirs.length > 2) {
    throw new Error('Supply one or two explicit predecessor client directories');
  }
  if (new Set([currentDir, ...precedingDirs].map(value => resolve(value))).size !== precedingDirs.length + 1) {
    throw new Error('Current and predecessor client directories must be distinct');
  }
  const current = await loadClient(currentDir);
  const predecessors = await Promise.all(precedingDirs.map(loadClient));
  // Pristine local builds may emit CSS and fonts not represented by the
  // Vite JS manifest. Copy only those immutable public types if missing.
  // All other unlisted types must already match current exactly.
  const unlistedCopyable = /\.(?:css|woff2?|ttf|otf)$/;
  const candidates = new Map();
  const priorReports = [];
  function register(path, record, declared) {
    const prior = candidates.get(path);
    if (prior && prior.sha256 !== record.sha256) throw new Error('Predecessor filename hash collision: ' + path);
    candidates.set(path, {...record, declared:declared || prior?.declared || false});
  }
  for (const previous of predecessors) {
    const verifiedIdentical = [];
    const retainedUnlisted = [];
    for (const [path, record] of previous.assets) register(path,record,true);
    for (const [path, record] of previous.unlisted) {
      const currentAsset = current.assets.get(path) ?? current.unlisted.get(path);
      if (currentAsset && currentAsset.sha256 !== record.sha256) {
        throw new Error('Existing filename hash collision: ' + path);
      }
      const evidence = {path,sha256:record.sha256,bytes:record.data.length};
      if (currentAsset) verifiedIdentical.push(evidence);
      else if (unlistedCopyable.test(path)) retainedUnlisted.push(evidence);
      else throw new Error('Unlisted predecessor asset missing or changed; cannot verify dependency closure: ' + path);
      // Include all CSS/fonts in the conservative size budget so rerunning
      // or partially copying cannot make the cap easier to satisfy.
      if (unlistedCopyable.test(path)) register(path,record,false);
    }
    priorReports.push({
      manifestSha256:previous.manifestSha256,
      assets:[...previous.assets.entries()].map(([path,record])=>({path,sha256:record.sha256,bytes:record.data.length})),
      unlistedVerifiedIdentical:verifiedIdentical,
      unlistedRetained:retainedUnlisted,
    });
  }
  const additions = [];
  const retained = [];
  let totalBytes = 0;
  let compatibilityBytes = 0;
  let budgetFiles = 0;
  let budgetBytes = 0;
  for (const [path, record] of [...candidates.entries()].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) {
    const destination = join(current.root, path);
    const st = await requireKind(destination, 'isFile', true);
    if (st) {
      const present = hash(await readFile(destination));
      if (present !== record.sha256) throw new Error('Existing filename hash collision: ' + path);
    } else {
      additions.push({ path, ...record });
      totalBytes += record.data.length;
    }
    if (!current.assets.has(path)) {
      budgetFiles++;
      budgetBytes += record.data.length;
      if (record.declared || !st) {
        compatibilityBytes += record.data.length;
        retained.push({path, sha256:record.sha256, bytes:record.data.length, source:record.declared?'manifest':'unlisted-css-or-font'});
      }
    }
  }
  // Also cap the full retained compatibility set, not just this invocation.
  // This keeps reruns and partial prior runs from bypassing the bound.
  if (additions.length > maxFiles || totalBytes > maxBytes || budgetFiles > maxFiles || budgetBytes > maxBytes) {
    throw new Error('Compatibility asset cap exceeded (64 files / 2 MiB)');
  }
  for (const {path,data} of additions) {
    await writeFile(join(current.root,path), data,{flag:'wx'});
  }
  return {
    schema: 'cdl-client-asset-compat-v1',
    currentManifestSha256: current.manifestSha256,
    predecessors: priorReports,
    retained,
    bytesAdded: totalBytes,
    filesAdded: additions.length,
    retainedBytes: compatibilityBytes,
    retainedFiles: retained.length,
    compatibilityBudgetFiles: budgetFiles,
    compatibilityBudgetBytes: budgetBytes,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [current, ...previous] = process.argv.slice(2);
    if (!current) throw new Error('Usage: node scripts/retain-client-assets.mjs CURRENT_CLIENT PREVIOUS_CLIENT [OLDER_CLIENT]');
    console.log(JSON.stringify(await retainClientAssets(current, previous), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
