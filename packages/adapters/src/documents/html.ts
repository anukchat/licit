import type { DocumentParser } from "@lecit/ports";
import { type CheerioAPI, load } from "cheerio";
import type { AnyNode } from "domhandler";

const SKIP = "script, style, noscript, nav, header, footer, aside, form, svg";
const BLOCK = "h1, h2, h3, h4, h5, h6, p, li, dt, dd, tr, pre, div";

/** Text of a node without the text of blocks nested inside it. */
function ownText($: CheerioAPI, node: AnyNode): string {
  if ($(node).is("tr")) {
    return $(node)
      .children("th, td")
      .map((_, cell) => $(cell).text().trim())
      .get()
      .join(" | ");
  }
  const copy = $(node).clone();
  copy.find(`${BLOCK}, table, ul, ol, dl`).remove();
  return copy.text();
}

export function htmlParser(): DocumentParser {
  return {
    async parse({ bytes }) {
      const $ = load(new TextDecoder().decode(bytes));
      $(SKIP).remove();
      const main = $("main").first();
      const root = main.length ? main : $("body");
      const texts = root
        .find(BLOCK)
        .toArray()
        .filter((node) => $(node).parents("tr").length === 0)
        .flatMap((node) =>
          $(node).is("pre")
            ? $(node)
                .text()
                .split(/\n\s*\n/)
            : [ownText($, node)],
        );
      return texts
        .map((text) => text.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .map((text, index) => ({ id: `B${index + 1}`, text }));
    },
  };
}
