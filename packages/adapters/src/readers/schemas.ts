import { type Element, isTag, isText } from "domhandler";
import type { Schema } from "./walk.ts";

const names = (list: string) => new Set(list.split(" "));

const USLM_PARTS = names(
  "title subtitle chapter subchapter part subpart division section subsection paragraph " +
    "subparagraph clause subclause item subitem level note notes sourceCredit quotedContent " +
    "toc meta table tr",
);
const USLM_BLOCKS = names(
  "p content chapeau continuation td th column layout header tocItem proviso signature name",
);

export const uslm: Schema = {
  role({ name }) {
    if (name === "num") return "label";
    if (name === "heading") return "heading";
    if (USLM_PARTS.has(name)) return "part";
    return USLM_BLOCKS.has(name) || name.includes(":") || name === "docNumber" ? "block" : "inline";
  },
  kind: ({ name }) => (name === "tr" ? "row" : name),
  id: ({ attribs }) => attribs.identifier,
  cite: ({ name, attribs }) =>
    name === "ref" && attribs.href?.startsWith("/us/") ? attribs.href : undefined,
};

const BILL_PARTS = names(
  "section subsection paragraph subparagraph clause subclause item subitem title subtitle " +
    "chapter subchapter part subpart division table row quoted-block toc",
);
const BILL_BLOCKS = names("text entry continuation-text toc-entry official-title action-desc");

export const congressBill: Schema = {
  role({ name }) {
    if (name === "enum") return "label";
    if (name === "header") return "heading";
    if (BILL_PARTS.has(name)) return "part";
    return BILL_BLOCKS.has(name) || name.includes(":") ? "block" : "inline";
  },
  kind: ({ name }) => name,
  id: ({ attribs }) => attribs.id,
  cite({ name, attribs }) {
    if (name !== "external-xref") return undefined;
    const [kind, a, b] = (attribs["parsable-cite"] ?? "").split("/");
    if (kind === "usc" && a && b) return `/us/usc/t${a}/s${b}`;
    return kind === "pl" && a && b ? `/us/pl/${a}/${b}` : undefined;
  },
};

const ECFR_PARTS = /^(DIV\d?|P|PSPACE|FP.*|TABLE|TR|EXAMPLE|EXTRACT|NOTE|EDNOTE|FTNT|CITA)$/;
const ECFR_BLOCKS = /^(TD|TH|LI|HED\d?|HD\d|CAPTION|AUTH|SOURCE|br|STARS)$/;
const ECFR_KINDS: Record<string, string> = {
  P: "paragraph",
  PSPACE: "paragraph",
  TABLE: "table",
  TR: "row",
};

export const ecfr: Schema = {
  role({ name }) {
    if (name === "HEADER" || name === "CFRTOC") return "skip";
    if (name === "HEAD") return "heading";
    if (ECFR_PARTS.test(name)) return name === "DIV" ? "block" : "part";
    return ECFR_BLOCKS.test(name) ? "block" : "inline";
  },
  kind({ name, attribs }) {
    // Only divisions say what they are in TYPE; on other elements it means something else.
    if (name.startsWith("DIV")) return (attribs.TYPE ?? name).toLowerCase();
    if (name.startsWith("FP")) return "paragraph";
    return ECFR_KINDS[name] ?? name.toLowerCase();
  },
  id({ name, attribs }) {
    if (!name.startsWith("DIV")) return;
    // In the bulk file a title's N is the volume; the title itself heads its NODE.
    if (attribs.TYPE === "TITLE" && attribs.NODE) return attribs.NODE.split(":")[0];
    return attribs.N?.replace(/^§+\s*/, "");
  },
};

const mixed = (element: Element) =>
  element.children.some((child) => isText(child) && child.data.trim());

/** For XML we have no rules for: elements holding elements are parts, text with markup stays whole. */
export const anyXml: Schema = {
  role(element) {
    const parent = element.parent;
    if (parent && isTag(parent) && mixed(parent)) return "inline";
    return element.children.some(isTag) && !mixed(element) ? "part" : "block";
  },
  kind: ({ name }) => name,
  id: ({ attribs }) => attribs.identifier ?? attribs.id ?? attribs.number ?? attribs.n ?? attribs.N,
};

const HTML_SKIP = names("script style noscript svg nav footer aside template");
const HTML_BLOCKS = names(
  "address article blockquote body caption dd details dialog div dl dt fieldset figcaption " +
    "figure form header hr li main ol p pre section summary tbody td tfoot th thead ul br",
);

export const html: Schema = {
  role({ name }) {
    if (HTML_SKIP.has(name)) return "skip";
    if (/^h[1-6]$/.test(name) || name === "table" || name === "tr") return "part";
    return HTML_BLOCKS.has(name) ? "block" : "inline";
  },
  kind: ({ name }) => (name === "table" ? "table" : name === "tr" ? "row" : name),
  id: ({ attribs }) => attribs.id,
};
