import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createModels } from "@earendil-works/pi-ai/models";
import {
  type FauxResponseFactory,
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
} from "@earendil-works/pi-ai/providers/faux";
import { memoryRecords } from "@lecit/adapters";
import { afterAll, describe, expect, it } from "vitest";
import { wire } from "./wire.ts";

const directory = mkdtempSync(join(tmpdir(), "lecit-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

const call = (name: string, args: Parameters<typeof fauxToolCall>[1]) =>
  fauxAssistantMessage([fauxToolCall(name, args)], { stopReason: "toolUse" });

const cite: FauxResponseFactory = (context) => {
  const snapshotId = /snapshot (pl-119-21@\w+)/.exec(JSON.stringify(context.messages))?.[1] ?? "";
  const citations = [{ snapshotId, blockIds: ["B1"] }];
  return call("submit_answer", { claims: [{ text: "The threshold is $2,000.", citations }] });
};

describe("the wired application", () => {
  it("takes a question to a cited answer through the real session host and parser", async () => {
    const faux = fauxProvider();
    faux.setResponses([
      call("search_source", { sourceId: "pl-119-21", query: "threshold" }),
      cite,
      fauxAssistantMessage("YES"),
    ]);
    const models = createModels();
    models.setProvider(faux.provider);
    const { provider, id } = faux.getModel();
    const page = new TextEncoder().encode("<main><p>The threshold is $2,000.</p></main>");

    const { research, records, host } = wire({
      records: memoryRecords(),
      connector: { fetch: async () => ({ bytes: page, contentType: "text/html" }) },
      models,
      model: { provider, modelId: id },
      directory,
    });
    const { matter, settled } = await research.ask("What is the 1099 threshold?");
    await settled;
    await host.close();

    expect(await records.matter(matter.id)).toMatchObject({ status: "answered" });
    const [claim] = (await records.answer(matter.id))?.claims ?? [];
    expect(claim).toMatchObject({
      status: "supported",
      quotes: [{ blockId: "B1", text: "The threshold is $2,000." }],
    });
  });
});
