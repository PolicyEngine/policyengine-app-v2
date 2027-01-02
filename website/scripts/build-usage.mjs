import { stat } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const outdir = join(import.meta.dir, "../public/usage");
const result = await Bun.build({
  entrypoints: [join(import.meta.dir, "../src/lib/usage/browser.ts")],
  target: "browser",
  format: "iife",
  minify: true,
  outdir,
  naming: "v1.js",
});
if (!result.success || result.outputs.length !== 1) {
  throw new AggregateError(result.logs, "Usage bundle failed");
}
const file = join(outdir, "v1.js");
const size = gzipSync(await Bun.file(file).arrayBuffer()).length;
if (!(await stat(file)).size || size > 15000) {
  throw new Error(`Invalid usage bundle (${size} bytes gzipped)`);
}
console.log(`Usage script: ${size} bytes gzipped`);
