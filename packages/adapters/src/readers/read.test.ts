import { type Part, textOf } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import { detect, readDocument } from "./read.ts";

const bytes = (text: string) => new TextEncoder().encode(text);

const USLM = `<?xml version="1.0" encoding="UTF-8"?>
<uscDoc xmlns="http://xml.house.gov/schemas/uslm/1.0"><main><title identifier="/us/usc/t26">
<section identifier="/us/usc/t26/s6041"><num value="6041">§ 6041.</num><heading> Information at source</heading>
<subsection identifier="/us/usc/t26/s6041/a"><num value="a">(a)</num><heading> Payments</heading>
<content><p>Payments of $2,000 or more, see <ref href="/us/usc/t26/s6042">section 6042</ref>(a)(1).</p></content>
</subsection></section></title></main></uscDoc>`;

const ECFR = `<?xml version="1.0"?>
<ECFR><DIV8 N="1.6041-1" TYPE="SECTION">
<HEAD>§ 1.6041-1   Return of information.</HEAD>
<P>(a) <I>General rule</I>—(1) Every person &amp; business.</P>
<EXAMPLE><HED>Example 1.</HED><PSPACE>(i) Facts.</PSPACE></EXAMPLE>
<CITA TYPE="N">[T.D. 9431]</CITA>
</DIV8></ECFR>`;

// The bulk file from govinfo wraps the same markup, numbers volumes and writes "§" in the number.
const ECFR_BULK = `<?xml version="1.0" encoding="UTF-8" ?>
<DLPSTEXTCLASS><HEADER><IDNO TYPE="title">26</IDNO></HEADER><TEXT><BODY><ECFRBRWS>
<DIV1 N="15" NODE="26:15" TYPE="TITLE"><HEAD>Title 26--Volume 15</HEAD>
<DIV8 N="§ 1.6041-1" NODE="26:15.0.1" TYPE="SECTION"><HEAD>§ 1.6041-1 Return.</HEAD>
<P>(a) General rule.</P></DIV8></DIV1></ECFRBRWS></BODY></TEXT></DLPSTEXTCLASS>`;

const HTML = `<!DOCTYPE html><html><head><title>t</title><style>p{}</style></head><body>
<nav>Menu</nav><main><h1>Instructions</h1><p>Read <b>this</b> first.</p>
<h2>Box 1</h2><ul><li>Fees<ul><li>Legal fees</li></ul></li></ul>
<table><tr><th>Year</th><th>Amount</th></tr><tr><td>2026</td><td>$2,000</td></tr></table>
<h2>Box 2</h2><p>Nothing.</p></main><footer>Foot</footer></body></html>`;

const find = (part: Part, kind: string): Part[] => [
  ...(part.kind === kind ? [part] : []),
  ...part.body.flatMap((item) => (typeof item === "string" ? [] : find(item, kind))),
];

describe("detect", () => {
  it.each([
    [USLM, "uslm"],
    [ECFR, "ecfr"],
    [ECFR_BULK, "ecfr"],
    ['<?xml version="1.0"?><pLaw xmlns="http://schemas.gpo.gov/xml/uslm"></pLaw>', "uslm"],
    [HTML, "html"],
    ["<?xml version='1.0'?><!-- c --><law><art n='1'>x</art></law>", "xml"],
    ["%PDF-1.7\n%âãÏÓ\n", "pdf"],
    ["Article 1. Words.", "text"],
    [
      '<?xml version="1.0"?>\n<!DOCTYPE bill PUBLIC "-//US Congress//DTDs/bill.dtd//EN" "bill.dtd">\n<bill></bill>',
      "congress-bill",
    ],
  ])("reads the content, not the name: %#", async (content, kind) => {
    expect(await detect(bytes(content))).toBe(kind);
  });
});

describe("readDocument", () => {
  it("keeps the US Code's own levels, numbers and identifiers", async () => {
    const tree = await readDocument(bytes(USLM));
    const [section] = find(tree, "section");
    expect(section).toMatchObject({
      id: "/us/usc/t26/s6041",
      label: "§ 6041.",
      heading: "Information at source",
    });
    expect(find(tree, "subsection")[0]).toMatchObject({
      label: "(a)",
      body: ["Payments of $2,000 or more, see section 6042(a)(1)."],
    });
  });

  it("gives the bulk regulations their title and bare section numbers", async () => {
    const tree = await readDocument(bytes(ECFR_BULK));
    expect(find(tree, "title")[0]?.id).toBe("26");
    expect(find(tree, "section")[0]?.id).toBe("1.6041-1");
    expect(textOf(tree).startsWith("Title 26")).toBe(true);
  });

  it("reads each regulation paragraph as its own part", async () => {
    const tree = await readDocument(bytes(ECFR));
    expect(find(tree, "section")[0]).toMatchObject({
      id: "1.6041-1",
      heading: "§ 1.6041-1 Return of information.",
    });
    expect(find(tree, "cita").map(textOf)).toEqual(["[T.D. 9431]"]);
    expect(find(tree, "paragraph").map(textOf)).toEqual([
      "(a) General rule—(1) Every person & business.",
      "(i) Facts.",
    ]);
  });

  it("nests a web page under its headings and keeps tables", async () => {
    const tree = await readDocument(bytes(HTML));
    const headings = find(tree, "section").map((part) => part.heading);
    expect(headings).toEqual(["Instructions", "Box 1", "Box 2"]);
    expect(find(tree, "row").map(textOf)).toEqual(["Year Amount", "2026 $2,000"]);
    expect(textOf(tree)).toBe(
      "Instructions Read this first. Box 1 Fees Legal fees Year Amount 2026 $2,000 Box 2 Nothing.",
    );
  });

  it("keeps a bill's section numbers and headings", async () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE bill PUBLIC "x" "bill.dtd"><bill><legis-body>
<section id="S1"><enum>1.</enum><header>Short title</header>
<subsection id="S2"><enum>(a)</enum><text>This <quote>Act</quote> applies.</text></subsection></section></legis-body></bill>`;
    const tree = await readDocument(bytes(xml));
    expect(find(tree, "section")[0]).toMatchObject({
      id: "S1",
      label: "1.",
      heading: "Short title",
    });
    expect(find(tree, "subsection")[0]).toMatchObject({
      label: "(a)",
      body: ["This Act applies."],
    });
  });

  it("reads XML it has never seen by its element structure", async () => {
    const xml = "<law><art n='1'><al>One.</al><al>Two <em>now</em>.</al></art></law>";
    const tree = await readDocument(bytes(xml));
    expect(find(tree, "art")[0]).toMatchObject({ kind: "art", id: "1" });
    expect(textOf(tree)).toBe("One. Two now.");
  });

  it("says when it cannot read a kind of file yet", async () => {
    await expect(readDocument(bytes("PK\u0003\u0004"))).rejects.toThrow("No reader for zip yet");
  });
});

describe("citations marked by the publisher", () => {
  const cites = (part: Part): string[] => [
    ...(part.cites ?? []),
    ...part.body.flatMap((item) => (typeof item === "string" ? [] : cites(item))),
  ];
  const read = async (xml: string) => cites(await readDocument(new TextEncoder().encode(xml)));

  it("reads US Code style references", async () => {
    const xml = `<uscDoc><section identifier="/us/usc/t26/s1"><content><p>See <ref href="/us/usc/t26/s2">section 2</ref> and <ref href="https://x.test">this</ref>.</p></content></section></uscDoc>`;
    expect(await read(xml)).toEqual(["/us/usc/t26/s2"]);
  });

  it("reads bill cross references", async () => {
    const xml = `<bill><section id="a"><text>Amend <external-xref legal-doc="usc" parsable-cite="usc/26/6041">6041</external-xref> and <external-xref legal-doc="public-law" parsable-cite="pl/119/21">that</external-xref>.</text></section></bill>`;
    expect(await read(xml)).toEqual(["/us/usc/t26/s6041", "/us/pl/119/21"]);
  });
});
