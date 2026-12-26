import { describe, expect, it } from "vitest";
import { htmlParser } from "./html.ts";

const parse = (html: string) =>
  htmlParser().parse({ bytes: new TextEncoder().encode(html), contentType: "text/html" });

describe("htmlParser", () => {
  it("numbers headings, paragraphs and table rows from the main content only", async () => {
    const blocks = await parse(`
      <nav><p>Menu</p></nav>
      <main><h2>Threshold</h2><p>At least   <b>$2,000</b>.</p><script>x()</script>
      <table><tr><th>Form</th><th>Due</th></tr><tr><td>1099-NEC</td><td>January 31</td></tr></table>
      </main><footer><p>Contact</p></footer>`);
    expect(blocks).toEqual([
      { id: "B1", text: "Threshold" },
      { id: "B2", text: "At least $2,000." },
      { id: "B3", text: "Form | Due" },
      { id: "B4", text: "1099-NEC | January 31" },
    ]);
  });

  it("keeps the text of a list item apart from the items nested in it", async () => {
    const blocks = await parse("<ul><li>Outer <p>detail</p></li></ul><div>Loose text</div>");
    expect(blocks.map((block) => block.text)).toEqual(["Outer", "detail", "Loose text"]);
  });

  it("splits preformatted law text on blank lines", async () => {
    const blocks = await parse(
      "<pre>SEC. 1. TITLE.\n\n    (a) In General.--Struck\nand added.</pre>",
    );
    expect(blocks.map((block) => block.text)).toEqual([
      "SEC. 1. TITLE.",
      "(a) In General.--Struck and added.",
    ]);
  });

  const annotate = (html: string, marked: string[]) =>
    htmlParser().annotate(
      { bytes: new TextEncoder().encode(html), contentType: "text/html" },
      { marked, url: "https://www.irs.gov/instructions/i1099mec" },
    );

  it("marks the cited passages on the page itself, with the ids parsing gave them", async () => {
    const page = await annotate(
      `<head><link rel="stylesheet" href="/site.css"><script>x()</script></head>
      <body><nav><p>Menu</p></nav><main><h2>Threshold</h2><p onclick="x()">At least <b>$2,000</b>.</p>
      </main></body>`,
      ["B2"],
    );
    expect(page).toContain('<h2 id="lecit-B1">Threshold</h2>');
    expect(page).toMatch(/<p id="lecit-B2" class="lecit-cited">At least <b>\$2,000<\/b>/);
    expect(page).toContain('<base href="https://www.irs.gov/instructions/i1099mec">');
    expect(page).toContain('href="/site.css"');
    expect(page).not.toMatch(/<script|onclick|Menu/);
  });

  it("marks single paragraphs inside preformatted law text", async () => {
    const page = await annotate("<pre>SEC. 1.\n\n  (a) Strike <a href='#x'>$600</a>.</pre>", [
      "B2",
    ]);
    expect(page).toContain('<span id="lecit-B1">SEC. 1.</span>');
    expect(page).toContain('<span id="lecit-B2" class="lecit-cited">  (a) Strike $600.</span>');
  });
});
