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
});
