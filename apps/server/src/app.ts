import { createHash } from "node:crypto";
import { htmlParser, webConnector } from "@lecit/adapters";
import { catalogue as defaultCatalogue, type Research } from "@lecit/core";
import type { Snapshot, Source } from "@lecit/domain";
import type { DocumentParser, Records, SourceConnector } from "@lecit/ports";
import { Hono, type MiddlewareHandler } from "hono";
import { copilot } from "./copilot.ts";
import { matchBlocks, type Official, officialDocument } from "./official.ts";

export type AppOptions = {
  records: Records;
  research: Research;
  catalogue?: Source[];
  parser?: DocumentParser;
  connector?: SourceConnector;
  checkNow(): Promise<void>;
};

// Stylesheets arriving after the first jump move the passage, so jump again once loaded.
const SCROLL = `addEventListener("load", () => {
  const show = () =>
    (document.querySelector(":target") ?? document.querySelector(".lecit-cited"))
      ?.scrollIntoView({ block: "center" });
  show();
  setTimeout(show, 500);
});`;
// The only script a saved page may run.
const SANDBOX = [
  "sandbox allow-scripts",
  "default-src 'none'",
  `script-src 'sha256-${createHash("sha256").update(SCROLL).digest("base64")}'`,
  "style-src https: 'unsafe-inline'",
  "img-src https: data:",
  "font-src https:",
].join("; ");

// Browsers cannot send JSON to another origin without asking first, which blocks forged posts.
const jsonOnly: MiddlewareHandler = async (c, next) => {
  if (c.req.method === "POST" && !c.req.header("content-type")?.startsWith("application/json")) {
    return c.json({ error: "Send JSON." }, 415);
  }
  await next();
};

export function createApp({
  records,
  research,
  catalogue = defaultCatalogue,
  parser = htmlParser(),
  connector = webConnector(),
  checkNow,
}: AppOptions) {
  async function sources() {
    const matters = await records.matters();
    const cited = await Promise.all(
      matters.map(async ({ id }) => {
        const claims = (await records.answer(id))?.claims ?? [];
        const snapshots = new Set(claims.flatMap((c) => c.quotes.map((q) => q.snapshotId)));
        const found = await Promise.all([...snapshots].map((item) => records.snapshot(item)));
        return { id, sourceIds: found.map((snapshot) => snapshot?.sourceId) };
      }),
    );
    return Promise.all(
      catalogue.map(async (source) => ({
        ...source,
        savedAt: (await records.latestSnapshot(source.id))?.fetchedAt,
        matterIds: cited.filter((item) => item.sourceIds.includes(source.id)).map((m) => m.id),
      })),
    );
  }

  /** The publisher's document, downloaded once and kept beside the snapshot. */
  async function published(snapshot: Snapshot, official: Official) {
    const key = `official:${snapshot.id}`;
    const kept = await records.original(key);
    if (kept) return kept;
    const fetched = await connector.fetch({ ...snapshot, url: official.url });
    await records.saveOriginal(key, fetched);
    return fetched;
  }

  /** The publisher's page with the same words marked, when they can be found on it. */
  async function officialPage(snapshot: Snapshot, official: Official, marked: string[]) {
    if (official.kind !== "page") return;
    try {
      const document = await published(snapshot, official);
      const blocks = await parser.parse(document);
      const found = snapshot.blocks
        .filter((block) => marked.includes(block.id))
        .flatMap((block) => matchBlocks(blocks, block.text));
      if (found.length) return parser.annotate(document, { marked: found, url: official.url });
    } catch (error) {
      console.error(error);
    }
  }

  /** How the original of a snapshot can be shown: its page, its PDF, or only its words. */
  async function shownAs(snapshot: Snapshot, marked: string[]) {
    const official = officialDocument(snapshot);
    if (!official) return "page";
    if (official.kind === "page") {
      return (await officialPage(snapshot, official, marked)) ? "page" : "text";
    }
    return published(snapshot, official).then(
      () => "pdf",
      () => "text",
    );
  }

  /** The downloaded page, or one rebuilt from its blocks for copies saved without it. */
  async function page(id: string, marked: string[]) {
    const snapshot = await records.snapshot(id);
    if (!snapshot) return;
    const official = officialDocument(snapshot);
    if (official) return officialPage(snapshot, official, marked);
    const text = () => {
      const paragraphs = snapshot.blocks.map((b) => `<p>${b.text.replace(/</g, "&lt;")}</p>`);
      return {
        bytes: new TextEncoder().encode(paragraphs.join("")),
        contentType: "text/html",
      };
    };
    const document = (await records.original(id)) ?? text();
    return parser.annotate(document, { marked, url: snapshot.url });
  }

  const agent = copilot(records, research);

  return new Hono()
    .use("/api/*", jsonOnly)
    .all("/api/copilotkit/*", (c) => agent(c.req.raw))
    .get("/api/matters", async (c) => c.json(await records.matters()))
    .get("/api/sources", async (c) => c.json(await sources()))
    .post("/api/watch", async (c) => {
      await checkNow();
      return c.json({}, 202);
    })
    .get("/api/snapshots/:id/original", async (c) => {
      const snapshot = await records.snapshot(c.req.param("id"));
      if (!snapshot) return c.json({ error: "Not found." }, 404);
      return c.json({ kind: await shownAs(snapshot, (c.req.query("mark") ?? "").split(",")) });
    })
    .get("/api/snapshots/:id/pdf", async (c) => {
      const snapshot = await records.snapshot(c.req.param("id"));
      const official = snapshot && officialDocument(snapshot);
      if (!snapshot || official?.kind !== "pdf") return c.json({ error: "Not found." }, 404);
      const { bytes } = await published(snapshot, official);
      c.header("content-type", "application/pdf");
      return c.body(new Uint8Array(bytes));
    })
    .get("/api/snapshots/:id/page", async (c) => {
      const marked = (c.req.query("mark") ?? "").split(",");
      const html = await page(c.req.param("id"), marked);
      if (!html) return c.json({ error: "Not found." }, 404);
      // A copy of someone else's page: none of its scripts, no forms, no access to this origin.
      c.header("content-security-policy", SANDBOX);
      return c.html(
        html.replace(/<\/body>(?![\s\S]*<\/body>)/, `<script>${SCROLL}</script></body>`),
      );
    })
    .get("/api/matters/:id", async (c) => {
      const matter = await records.matter(c.req.param("id"));
      if (!matter) return c.json({ error: "Not found." }, 404);
      const answer = await records.answer(matter.id);
      const cited = new Set(answer?.claims.flatMap((x) => x.quotes.map((q) => q.snapshotId)));
      const found = await Promise.all([...cited].map((id) => records.snapshot(id)));
      const snapshots = found.filter((snapshot) => snapshot !== undefined);
      return c.json({ matter, answer, snapshots });
    });
}
