import type { Part } from "@lecit/domain";
import { type AnyNode, type Element, isTag, isText } from "domhandler";

export type Role = "part" | "label" | "heading" | "block" | "inline" | "skip";

export type Schema = {
  role(element: Element): Role;
  kind(element: Element): string;
  id(element: Element): string | undefined;
  onPart?(part: Part, element: Element): void;
  /** The provision this element points to, as the publisher marked it. */
  cite?(element: Element): string | undefined;
};

export const tidy = (text: string) => text.replace(/\s+/g, " ").trim();

export function textContent(node: AnyNode): string {
  if (isText(node)) return node.data;
  return "children" in node ? node.children.map(textContent).join("") : "";
}

/** Turns markup into parts, keeping every piece of text in the order it was written. */
export function walk(nodes: AnyNode[], schema: Schema, root: Part): Part {
  let buffer = "";
  const flush = (part: Part) => {
    const text = tidy(buffer);
    if (text) part.body.push(text);
    buffer = "";
  };
  const visit = (node: AnyNode, part: Part) => {
    if (isText(node)) buffer += node.data;
    if (!isTag(node)) {
      // CDATA sections hold text too.
      if (node.type === "cdata") buffer += textContent(node);
      return;
    }
    const cite = schema.cite?.(node);
    if (cite) {
      part.cites ??= [];
      part.cites.push(cite);
    }
    const role = schema.role(node);
    if (role === "skip") return;
    if (role === "inline") {
      for (const child of node.children) visit(child, part);
      return;
    }
    flush(part);
    if (role === "part") {
      const id = schema.id(node);
      const child: Part = { kind: schema.kind(node), ...(id && { id }), body: [] };
      schema.onPart?.(child, node);
      for (const item of node.children) visit(item, child);
      flush(child);
      if (child.label || child.heading || child.body.length) part.body.push(child);
      return;
    }
    // A number or heading counts as the part's own only when nothing came before it.
    const opening = part.body.length === 0 && !part.heading;
    if (role === "label" && opening && !part.label) part.label = tidy(textContent(node));
    else if (role === "heading" && opening) part.heading = tidy(textContent(node));
    else {
      for (const child of node.children) visit(child, part);
      flush(part);
    }
  };
  for (const node of nodes) visit(node, root);
  flush(root);
  return root;
}
