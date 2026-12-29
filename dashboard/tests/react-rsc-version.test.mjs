import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file) => JSON.parse(readFileSync(new URL("../" + file, import.meta.url), "utf8"));
const manifest = read("package.json");
const lock = read("package-lock.json").packages;
const release = manifest.dependencies.react;

test("React, DOM, RSC and their installed copies use one exact reviewed release", () => {
  assert.match(release, /^19\.3\.[1-9]\d*$/, "Review the RSC patch floor before changing release lines");
  for (const name of ["react", "react-dom", "react-server-dom-webpack"]) {
    const section = name === "react-server-dom-webpack" ? "devDependencies" : "dependencies";
    assert.equal(manifest[section][name], release, name);
    assert.equal(lock[""][section][name], release, name);
    assert.equal(lock["node_modules/" + name].version, release, name);
    assert.equal(read("node_modules/" + name + "/package.json").version, release, name);
  }
  for (const [path, entry] of Object.entries(lock)) {
    if (/(?:^|\/)node_modules\/(?:react|react-dom|react-server-dom-(?:webpack|turbopack|parcel))$/.test(path)) {
      assert.equal(entry.version, release, path);
    }
  }
});

test("the RSC fallback shipped inside the Vite plugin matches the active transport", () => {
  const vendor = read("node_modules/@vitejs/plugin-rsc/dist/vendor/react-server-dom/package.json");
  assert.equal(vendor.name, "react-server-dom-webpack");
  assert.equal(vendor.version, release);
});

test("React type packages are pinned to the same minor line as the runtime", () => {
  for (const name of ["@types/react", "@types/react-dom"]) {
    const version = manifest.devDependencies[name];
    assert.match(version, /^\d+\.\d+\.\d+$/);
    assert.deepEqual(version.split(".").slice(0, 2), release.split(".").slice(0, 2));
    assert.equal(lock[""].devDependencies[name], version);
    assert.equal(lock["node_modules/" + name].version, version);
    assert.equal(read("node_modules/" + name + "/package.json").version, version);
  }
});
