import type { Part } from "@lecit/domain";

const nested = (value: unknown): value is object => typeof value === "object" && value !== null;

function part(value: object, heading?: string): Part {
  const id = "id" in value ? value.id : "identifier" in value ? value.identifier : undefined;
  const list = Array.isArray(value);
  return {
    kind: list ? "list" : "object",
    ...((typeof id === "string" || typeof id === "number") && { id: String(id) }),
    ...(heading && { heading }),
    body: Object.entries(value).flatMap(([key, child]): (string | Part)[] => {
      if (nested(child)) return [part(child, list ? undefined : key)];
      if (child === null || child === "") return [];
      return [list ? String(child) : `${key}: ${child}`];
    }),
  };
}

/** Each object is a part; each plain value stays with the key that names it. */
export function jsonTree(value: unknown): Part {
  const body = nested(value) ? part(value).body : [String(value)];
  return { kind: "document", body };
}
