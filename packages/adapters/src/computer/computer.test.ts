import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { afterAll, describe, expect, it } from "vitest";
import { dockerComputer } from "./docker.ts";
import { microsandboxComputer } from "./microsandbox.ts";

const image = process.env.LECIT_COMPUTER_IMAGE;
const msb = process.env.LECIT_MSB;
const name = "lecit-computer-test";

// LECIT_MSB picks the microVM; without it the same image runs in Docker.
const make = () =>
  msb
    ? microsandboxComputer({ msb, image: image ?? "", name })
    : dockerComputer({ image: image ?? "", name });

describe.skipIf(!image)(msb ? "microsandboxComputer" : "dockerComputer", () => {
  const computer = make();
  afterAll(() => computer.reset(), 60_000);

  async function run(command: string) {
    let output = "";
    const result = await computer.env.exec(
      command,
      {
        onOutput: (text) => {
          output += text;
        },
      },
      BACKGROUND_CONTEXT,
    );
    return { ok: result.ok && result.value.exitCode === 0, output };
  }

  it("runs commands and keeps files across a restart but not a reset", async () => {
    await computer.start();
    expect((await run("echo kept > note")).ok).toBe(true);
    await computer.stop();
    await computer.start();
    expect((await run("cat note")).output.trim()).toBe("kept");
    await computer.reset();
    await computer.start();
    expect((await run("cat note")).ok).toBe(false);
  }, 180_000);

  it("reads a page with its own browser", async () => {
    await computer.start();
    const page = "data:text/html,<h1>Filed</h1>";
    const { output } = await run(`agent-browser open '${page}' && agent-browser get text h1`);
    expect(output).toContain("Filed");
  }, 120_000);
});
