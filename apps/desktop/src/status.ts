import { execFile } from "node:child_process";
import { promisify } from "node:util";

export type Computer = "ready" | "no-docker" | "no-image";

export type Status = {
  running: boolean;
  matters: number;
  sources: number;
  lastRead?: string | undefined;
  computer: Computer;
};

async function computerState(image: string, path: string): Promise<Computer> {
  const docker = (...args: string[]) =>
    promisify(execFile)("docker", args, { env: { ...process.env, PATH: path }, timeout: 5000 })
      .then(() => true)
      .catch(() => false);
  if (!(await docker("info"))) return "no-docker";
  return (await docker("image", "inspect", image)) ? "ready" : "no-image";
}

async function get<T>(url: string): Promise<T[]> {
  const response = await fetch(url);
  return response.ok ? response.json() : [];
}

export async function readStatus(
  origin: string | undefined,
  image: string,
  path: string,
): Promise<Status> {
  const [matters, sources, computer] = await Promise.all([
    origin ? get<unknown>(`${origin}/api/matters`) : [],
    origin ? get<{ savedAt?: string }>(`${origin}/api/sources`) : [],
    computerState(image, path),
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
  };
}
