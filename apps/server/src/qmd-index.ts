import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openPostgresLibrary } from "@lecit/adapters";
import { config } from "./config.ts";
import { loadQmd, writeSections } from "./qmd.ts";

const dir = config.LECIT_QMD;
if (!dir) throw new Error("Set LECIT_QMD to a directory with @tobilu/qmd installed in it.");

const library = await openPostgresLibrary(config.DATABASE_URL);
const names = await writeSections(await library.texts(), join(dir, "docs"));
await library.close();
await writeFile(join(dir, "names.json"), JSON.stringify(names));
console.log(`${names.length} sections written`);

const started = Date.now();
const spent = () => `${Math.round((Date.now() - started) / 1000)} s`;
const store = await loadQmd(dir);
await store.update();
console.log(`Words indexed after ${spent()}`);
console.log(await store.embed());
console.log(`Meanings indexed after ${spent()}`);
await store.close();
