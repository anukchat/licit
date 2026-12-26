import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Connection, RemoteExecutionEnv } from "@earendil-works/pi-env";
import type { AgentComputer } from "@lecit/ports";

export type MicrosandboxComputerOptions = {
  /** Path of the msb program. */
  msb: string;
  image: string;
  name: string;
  env?: Record<string, string>;
};

/** A microVM that needs no Docker. Only /workspace outlives a restart. */
export function microsandboxComputer({ msb, image, name, env }: MicrosandboxComputerOptions) {
  const run = (...args: string[]) => promisify(execFile)(msb, args);
  const volume = `${name}-workspace`;
  const command: [string, ...string[]] = [
    msb,
    ...["exec", "--stream", "--quiet", name, "--", "pi-env"],
  ];
  const connection = new Connection({ command });

  return {
    env: new RemoteExecutionEnv({ connection, id: name, cwd: "/workspace" }),
    async start() {
      // A file rather than flags, so keys in env never show in the process list.
      const directory = await mkdtemp(join(tmpdir(), "lecit-computer-"));
      const file = join(directory, "sandbox.yaml");
      const sandbox = {
        image,
        resources: { cpus: 2, memory: "2G" },
        runtime: { workdir: "/workspace", env: env ?? {} },
        network: "public",
        mounts: [
          { named: volume, target: "/workspace", create: "ensure-exists", uid: 1000, gid: 1000 },
        ],
      };
      try {
        await writeFile(file, JSON.stringify(sandbox), { mode: 0o600 });
        // Recreated each time, so a new image or key takes effect.
        await run("create", "--name", name, "--file", file, "--pull", "never", "--replace");
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
    async stop() {
      await run("stop", "--timeout", "10", name);
    },
    async reset() {
      await run("remove", "--force", name).catch(() => undefined);
      await run("volume", "remove", volume).catch(() => undefined);
    },
  } satisfies AgentComputer & { env: RemoteExecutionEnv };
}
