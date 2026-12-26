import { cp, mkdir, rm } from "node:fs/promises";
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
  // Native add-ons cannot be bundled; they are resolved from node_modules.
  external: ["pg-native", "@huggingface/transformers", "@llamaindex/liteparse"],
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

// The microVM program ships beside the app. Platforms without one keep using Docker.
const vendor = join(import.meta.dirname, "vendor/microsandbox");
await rm(vendor, { recursive: true, force: true });
await mkdir(vendor, { recursive: true });
const platform = `${process.platform}-${process.arch}`;
if (["darwin-arm64", "linux-x64", "linux-arm64"].includes(platform)) {
  const abi = process.platform === "linux" ? "-gnu" : "";
  const sdk = createRequire(createRequire(import.meta.url).resolve("microsandbox"));
  const manifest = sdk.resolve(`@superradcompany/microsandbox-${platform}${abi}/package.json`);
  for (const folder of ["bin", "lib"]) {
    const options = { recursive: true, verbatimSymlinks: true };
    await cp(join(dirname(manifest), folder), join(vendor, folder), options);
  }
}
