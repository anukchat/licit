import { type Part, textOf } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import { detect, readDocument } from "./read.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
const read = (text: string) => readDocument(bytes(text));
const parts = (part: Part): Part[] =>
  part.body.flatMap((item) => (typeof item === "string" ? [] : [item, ...parts(item)]));

/** The smallest PDF with one line of large type over one line of small type. */
function pdf(title: string, line: string): Uint8Array {
  const page = `BT /F1 24 Tf 50 750 Td (${title}) Tj /F1 11 Tf 0 -40 Td (${line}) Tj ET`;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${page.length}>>\nstream\n${page}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let file = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const table = offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("");
  const xref = file.length;
  file += `xref\n0 6\n0000000000 65535 f \n${table}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return bytes(file);
}

describe("markdown", () => {
  const text = `# Rules

Intro with a [link](https://x.test).

## Payments

| Kind | Amount |
| --- | --- |
| Rent | $2,000 |

- first item
- second item

![A chart](chart.png)
`;

  it("splits by heading, keeping tables, lists and images as their own parts", async () => {
    expect(await detect(bytes(text))).toBe("markdown");
    const tree = await read(text);
    const all = parts(tree);
    expect(all.filter((p) => p.kind === "section").map((p) => p.heading)).toEqual([
      "Rules",
      "Payments",
    ]);
    expect(all.filter((p) => p.kind === "row").map((p) => p.body)).toEqual([
      ["Kind | Amount"],
      ["Rent | $2,000"],
    ]);
    expect(all.filter((p) => p.kind === "item")).toHaveLength(2);
    expect(all.find((p) => p.kind === "image")?.body).toEqual(["A chart"]);
    expect(textOf(tree)).toContain("Intro with a link.");
  });
});

describe("json", () => {
  it("splits by object, naming each part by its key or id", async () => {
    const text = JSON.stringify({ rates: [{ id: "king", rate: 10.35, note: "local" }] });
    expect(await detect(bytes(text))).toBe("json");
    const all = parts(await read(text));
    const king = all.find((p) => p.id === "king");
    expect(all[0]?.heading).toBe("rates");
    expect(king?.body).toEqual(["id: king", "rate: 10.35", "note: local"]);
  });

  it("reads text that only looks like it as text", async () => {
    expect(await detect(bytes("[1] See the note."))).toBe("text");
  });
});

describe("pdf", () => {
  it("reads the words through Markdown", async () => {
    const file = pdf("Filing Rules", "Pay $2,000 or more.");
    expect(await detect(file)).toBe("pdf");
    expect(textOf(await readDocument(file))).toContain("Pay $2,000 or more.");
  });
});
