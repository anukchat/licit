import type { SourceConnector } from "@lecit/ports";

export function webConnector(fetcher: typeof fetch = fetch): SourceConnector {
  return {
    async fetch({ url }) {
      const response = await fetcher(url, {
        headers: { "user-agent": "lecit/0.1" },
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      return {
        bytes: new Uint8Array(await response.arrayBuffer()),
        contentType: response.headers.get("content-type") ?? "application/octet-stream",
      };
    },
  };
}
