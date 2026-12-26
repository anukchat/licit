import type { Answer, Matter, Snapshot } from "@lecit/domain";

export type MatterView = { matter: Matter; answer?: Answer; snapshots: Snapshot[]; step?: string };

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!response.ok) throw new Error((await response.json()).error ?? response.statusText);
  return response.json();
}

export const api = {
  checkSources: () => call("/api/watch", {}),
  matters: () => call<Matter[]>("/api/matters"),
  matter: (id: string) => call<MatterView>(`/api/matters/${id}`),
  ask: (question: string) => call<Matter>("/api/matters", { question }),
  reply: (id: string, text: string) => call<Matter>(`/api/matters/${id}/reply`, { text }),
};
