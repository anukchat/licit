import { cp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { build } from "esbuild";

const root = join(import.meta.dirname, "../..");
const out = join(import.meta.dirname, "dist");
const adapters = createRequire(join(root, "packages/adapters/package.json"));
const pglite = dirname(adapters.resolve("@electric-sql/pglite"));

await rm(out, { recursive: true, force: true });

const shared = { bundle: true, platform: "node", format: "esm", target: "node24" } as const;
await build({
  ...shared,
  entryPoints: [join(import.meta.dirname, "src/main.ts")],
  outfile: join(out, "main.js"),
  external: ["electron"],
});
await build({
  ...shared,
  format: "cjs",
  entryPoints: ["preload", "app-preload"].map((name) =>
    join(import.meta.dirname, `src/${name}.ts`),
  ),
  outdir: out,
  outExtension: { ".js": ".cjs" },
  external: ["electron"],
});
await build({
  bundle: true,
  format: "iife",
  entryPoints: [join(import.meta.dirname, "src/page/settings.ts")],
  outfile: join(out, "settings.js"),
});
for (const file of ["settings.html", "settings.css"]) {
  await cp(join(import.meta.dirname, "src/page", file), join(out, file));
}
await build({
  ...shared,
  entryPoints: [join(root, "apps/server/src/main.ts")],
  outfile: join(out, "server.mjs"),
  external: ["pg-native"],
  // Some dependencies are CommonJS and call require() for Node built-ins.
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
});

for (const file of ["pglite.wasm", "pglite.data", "initdb.wasm"]) {
  await cp(join(pglite, file), join(out, file));
}
await cp(join(root, "apps/web/dist"), join(out, "web"), { recursive: true });
await cp(join(root, "packages/adapters/migrations"), join(out, "migrations"), { recursive: true });
