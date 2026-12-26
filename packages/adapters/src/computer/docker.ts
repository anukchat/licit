import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Connection, RemoteExecutionEnv } from "@earendil-works/pi-env";
import type { AgentComputer } from "@lecit/ports";

const docker = (...args: string[]) => promisify(execFile)("docker", args);

export type DockerComputerOptions = { image: string; name: string };

export function dockerComputer({ image, name }: DockerComputerOptions) {
  // The key is passed through by name, so it never shows in the process list.
  const limits = ["--cap-drop=ALL", "--security-opt=no-new-privileges", "--memory=2g"];
  const connection = new Connection({ command: ["docker", "exec", "-i", name, "pi-env"] });

  return {
    env: new RemoteExecutionEnv({ connection, id: name, cwd: "/workspace" }),
    async start() {
      const found = await docker("container", "inspect", name).catch(() => undefined);
      if (found) return void (await docker("start", name));
      await docker(
        ...["run", "-d", "--init", "--name", name, "--pids-limit=512", ...limits],
        ...["-v", `${name}:/workspace`, "-e", "CLOAKBROWSER_LICENSE_KEY", image],
      );
    },
    async stop() {
      await docker("stop", "--time=2", name);
    },
    async reset() {
      await docker("rm", "-f", name).catch(() => undefined);
      await docker("volume", "rm", "-f", name);
    },
  } satisfies AgentComputer & { env: RemoteExecutionEnv };
}
