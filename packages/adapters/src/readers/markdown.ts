import type { Part } from "@lecit/domain";
import type { Nodes, Root, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { tidy } from "./walk.ts";

const plain = (node: Nodes): string => {
  if (node.type === "image") return "";
  if (node.type === "break") return " ";
  if ("value" in node) return node.value;
  return "children" in node ? node.children.map(plain).join("") : "";
};

const images = (node: Nodes): Part[] => {
  if (node.type === "image")
    return [{ kind: "image", label: node.url, body: node.alt ? [node.alt] : [] }];
  return "children" in node ? node.children.flatMap(images) : [];
};

function blocks(node: RootContent): (string | Part)[] {
  if (node.type === "table") {
    const rows: Part[] = node.children.map((row) => ({
      kind: "row",
      body: [row.children.map((cell) => tidy(plain(cell))).join(" | ")],
    }));
    return [{ kind: "table", body: rows }];
  }
  if (node.type === "list") {
    const items: Part[] = node.children.map((item) => ({
      kind: "item",
      body: item.children.flatMap(blocks),
    }));
    return [{ kind: "list", body: items }];
  }
  if (node.type === "blockquote") return node.children.flatMap(blocks);
  const text = tidy(plain(node));
  return [...(text ? [text] : []), ...images(node)];
}

/** Sections by heading level, with tables, lists and images as parts of their own. */
export function markdownTree(source: string): Part {
  const tree: Root = fromMarkdown(source, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });
  const root: Part = { kind: "document", body: [] };
  const open = [{ level: 0, part: root }];
  for (const node of tree.children) {
    if (node.type === "heading") {
      while ((open.at(-1)?.level ?? 0) >= node.depth) open.pop();
      const section: Part = { kind: "section", heading: tidy(plain(node)), body: [] };
      open.at(-1)?.part.body.push(section);
      open.push({ level: node.depth, part: section });
    } else open.at(-1)?.part.body.push(...blocks(node));
  }
  return root;
}
