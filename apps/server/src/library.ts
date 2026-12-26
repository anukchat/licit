import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { detect, piHost, readDocument } from "@lecit/adapters";
import { judged, libraryAgent } from "@lecit/core";
import { nestNumbered, type Part, passages } from "@lecit/domain";
import { config } from "./config.ts";
import { decider } from "./decider.ts";
import { modelsFor } from "./models.ts";
import { openLibrary } from "./open-library.ts";

const USAGE = `Usage:
  pnpm library load <files...> [--section /us/usc/t26]   what a bare "section N" means
  pnpm library index                                     read stored documents for meaning
  pnpm library search <words>
  pnpm library read <address>
  pnpm library ask <question>`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { section: { type: "string" } },
});
const [command, ...rest] = positionals;
if (!command || (!rest.length && command !== "index")) throw new Error(USAGE);

const library = await openLibrary();
const model = decider();
const agent = libraryAgent(model ? judged(library, model) : library);

// A regulation file names its own title; bare numbers elsewhere mean nothing without being told.
const titleOf = (part: Part): string | undefined =>
  part.kind === "title"
    ? part.id
    : part.body.flatMap((item) => (typeof item === "string" ? [] : [titleOf(item)])).find(Boolean);

async function load(file: string) {
  // pnpm runs this from apps/server; a path means what it meant where the command was typed.
  const bytes = await readFile(resolve(process.env.INIT_CWD ?? ".", file));
  const format = await detect(bytes);
  const read = await readDocument(bytes);
  const tree = format === "ecfr" ? nestNumbered(read).tree : read;
  const title = format === "ecfr" ? titleOf(tree) : undefined;
  const doc = basename(file, extname(file));
  const found = passages(tree, {
    doc,
    ...(title && { title }),
    proposed: format === "congress-bill",
    ...(values.section && { section: values.section }),
  });
  await library.put(doc, found);
  console.log(`${doc}: ${found.length} passages`);
}

async function ask(question: string) {
  const directory = await mkdtemp(join(tmpdir(), "lecit-ask-"));
  const host = piHost({
    directory,
    agents: { library: agent },
    models: modelsFor(config.LECIT_MODEL),
    model: config.LECIT_MODEL,
  });
  const id = crypto.randomUUID();
  const outcome = await host.send(
    { sessionId: id, agent: "library", input: question, requestId: id },
    (step) => {
      if (step.type === "tool") console.error(`> ${step.name} ${JSON.stringify(step.args)}`);
    },
  );
  console.log(outcome.status === "done" ? outcome.text : `Failed: ${outcome.reason}`);
  await host.close();
  await rm(directory, { recursive: true, force: true });
}

const tool = async (name: string, args: unknown) => {
  const found = agent.tools.find((item) => item.name === name);
  const context = { sessionId: "cli", signal: new AbortController().signal };
  console.log((await found?.execute(found.parameters.parse(args), context))?.output);
};

if (command === "load") for (const file of rest) await load(file);
else if (command === "index") console.log(`${await library.index()} documents read`);
else if (command === "search") await tool("search", { words: rest.join(" ") });
else if (command === "read") await tool("read", { address: rest.join(" ") });
else if (command === "ask") await ask(rest.join(" "));
else throw new Error(USAGE);

await library.close();
