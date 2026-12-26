import type { DocumentParser } from "@lecit/ports";
import { type CheerioAPI, load } from "cheerio";
import type { AnyNode, Element } from "domhandler";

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

type Passage = { node: Element; texts: string[] };

/** The one walk that numbers blocks, so ids mean the same when read and when shown. */
function passages($: CheerioAPI): Passage[] {
  $(SKIP).remove();
  const main = $("main").first();
  const root = main.length ? main : $("body");
  const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
  return root
    .find(BLOCK)
    .toArray()
    .filter((node) => $(node).parents("tr").length === 0)
    .map((node) => {
      const texts = $(node).is("pre")
        ? $(node)
            .text()
            .split(/\n\s*\n/)
        : [ownText($, node)];
      return { node, texts };
    })
    .filter((passage) => passage.texts.some((text) => tidy(text)));
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const STYLE = `<style>
  .lecit-cited { background: #fdf0c4 !important; color: #171b25 !important; box-shadow: -4px 0 0 #d69e00; }
  .lecit-cited:target { background: #ffe27a !important; outline: 2px solid #d69e00; }
  [id^="lecit-"] { scroll-margin-top: 30vh; }
  body { padding: 1rem 1.5rem; line-height: 1.55; }
  .indent-1 { margin-left: 1.5rem; } .indent-2 { margin-left: 3rem; }
  .indent-3 { margin-left: 4.5rem; } .indent-4 { margin-left: 6rem; }
  pre { white-space: pre-wrap; }
</style>`;

export function htmlParser(): DocumentParser {
  const read = (bytes: Uint8Array) => load(new TextDecoder().decode(bytes));
  return {
    async parse({ bytes }) {
      const $ = read(bytes);
      return passages($)
        .flatMap((passage) => passage.texts)
        .map((text) => text.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .map((text, index) => ({ id: `B${index + 1}`, text }));
    },

    async annotate({ bytes }, { marked, url }) {
      const $ = read(bytes);
      const cited = new Set(marked);
      let count = 0;
      const next = () => {
        const id = `B${++count}`;
        return { id: `lecit-${id}`, class: cited.has(id) ? "lecit-cited" : "" };
      };
      for (const { node, texts } of passages($)) {
        if ($(node).is("pre")) {
          const spans = texts.map((text) => {
            if (!text.trim()) return "";
            const mark = next();
            const kind = mark.class && ` class="${mark.class}"`;
            return `<span id="${mark.id}"${kind}>${escapeHtml(text)}</span>`;
          });
          $(node).html(spans.filter(Boolean).join("\n\n"));
        } else {
          const mark = next();
          $(node).attr("id", mark.id);
          if (mark.class) $(node).addClass(mark.class);
        }
      }
      $("script, base, meta[http-equiv], iframe, object, embed").remove();
      $("*").each((_, element) => {
        if (!("attribs" in element)) return;
        for (const name of Object.keys(element.attribs)) {
          if (name.startsWith("on")) $(element).removeAttr(name);
        }
      });
      $("head").prepend(
        `<meta charset="utf-8"><base href="${escapeHtml(url).replace(/"/g, "&quot;")}">`,
      );
      $("head").append(STYLE);
      return $.html();
    },
  };
}
