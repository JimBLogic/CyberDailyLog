import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as zlib from "node:zlib";

test("the documented build runtime supports locked Worker tools and zstd", () => {
  const pkg = JSON.parse(readFileSync("package.json","utf8"));
  const lock = JSON.parse(readFileSync("package-lock.json","utf8"));
  assert.equal(lock.packages[""].engines.node, pkg.engines.node);
  const number = version => {
    assert.match(version, /^\d+\.\d+\.\d+$/);
    return version.split(".").reduce((n, part) => n*10000 + Number(part),0);
  };
  const floor = number(pkg.engines.node.replace(/^>=/,""));
  for (const name of ["wrangler","miniflare","undici"]) {
    const required = lock.packages["node_modules/"+name].engines.node;
    assert.ok(floor >= number(required.replace(/^>=/,"")), name + " requires " + required);
  }
  assert.ok(number(process.versions.node) >= floor);
  assert.equal(typeof zlib.createZstdDecompress, "function");
});
