import { execFile } from "node:child_process";
import { promisify } from "node:util";

export type Computer = "ready" | "no-docker" | "no-image";

export type Machine = { image: string; msb: string | undefined; path: string };

export type Status = {
  running: boolean;
  matters: number;
  sources: number;
  lastRead?: string | undefined;
  computer: Computer;
  microVm: boolean;
};

const run = (file: string, args: string[], path: string, timeout: number) =>
  promisify(execFile)(file, args, {
    env: { ...process.env, PATH: path },
    timeout,
    maxBuffer: 16 * 1024 * 1024,
  });

const succeeds = (file: string, args: string[], path: string) =>
  run(file, args, path, 10_000)
    .then(() => true)
    .catch(() => false);

async function computerState({ image, msb, path }: Machine): Promise<Computer> {
  if (msb) {
    return (await succeeds(msb, ["image", "inspect", image], path)) ? "ready" : "no-image";
  }
  if (!(await succeeds("docker", ["info"], path))) return "no-docker";
  return (await succeeds("docker", ["image", "inspect", image], path)) ? "ready" : "no-image";
}

export async function downloadImage({ image, msb, path }: Machine) {
  if (msb) await run(msb, ["pull", "--quiet", image], path, 30 * 60_000);
}

async function get<T>(url: string): Promise<T[]> {
  const response = await fetch(url);
  return response.ok ? response.json() : [];
}

export async function readStatus(origin: string | undefined, machine: Machine): Promise<Status> {
  const [matters, sources, computer] = await Promise.all([
    origin ? get<unknown>(`${origin}/api/matters`) : [],
    origin ? get<{ savedAt?: string }>(`${origin}/api/sources`) : [],
    computerState(machine),
  ]);
  return {
    running: origin !== undefined,
    matters: matters.length,
    sources: sources.length,
    lastRead: sources
      .flatMap((source) => source.savedAt ?? [])
      .sort()
      .at(-1),
    computer,
    microVm: machine.msb !== undefined,
  };
}
