import type { Answer, Matter, Snapshot, Source } from "@lecit/domain";

export type MatterView = { matter: Matter; answer?: Answer; snapshots: Snapshot[] };

export type WatchedSource = Source & { savedAt?: string; matterIds: string[] };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (response.status === 404) return undefined as T;
  if (!response.ok) throw new Error((await response.json()).error ?? response.statusText);
  return response.json();
}

export type Shown = "page" | "pdf" | "text";

export const api = {
  original: async (snapshotId: string, mark: string) =>
    (
      await call<{ kind: Shown }>(
        `/api/snapshots/${encodeURIComponent(snapshotId)}/original?mark=${mark}`,
      )
    ).kind,
  matters: () => call<Matter[]>("/api/matters"),
  matter: (id: string) => call<MatterView | undefined>(`/api/matters/${id}`),
  sources: () => call<WatchedSource[]>("/api/sources"),
  checkSources: () =>
    call("/api/watch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
};
