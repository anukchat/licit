import { describe, expect, it } from "vitest";
import { applyChange, changeFromEnv, type Saved, serverEnv, view } from "./settings.ts";

const cipher = {
  encrypt: (text: string) => `locked:${text}`,
  decrypt: (stored: string) => stored.replace("locked:", ""),
};
const empty: Saved = { secrets: {} };
const base = { LECIT_MODEL: "anthropic/a", ANTHROPIC_API_KEY: "from-env" };

describe("desktop settings", () => {
  it("uses the environment until something is saved", () => {
    expect(serverEnv(base, empty, cipher)).toEqual({ ...base, LECIT_COMPUTER_IMAGE: "" });
    expect(view(base, empty, true)).toMatchObject({
      model: "anthropic/a",
      keys: { ANTHROPIC_API_KEY: "env" },
    });
  });

  it("stores keys encrypted and lets them win over the environment", () => {
    const saved = applyChange(
      empty,
      {
        model: "openai/b",
        computer: true,
        library: true,
        watch: "0 3 * * *",
        secrets: { OPENAI_API_KEY: "sk", PATH: "/tmp" },
      },
      cipher,
    );
    expect(saved.secrets).toEqual({ OPENAI_API_KEY: "locked:sk" });
    expect(serverEnv(base, saved, cipher)).toMatchObject({
      LECIT_MODEL: "openai/b",
      OPENAI_API_KEY: "sk",
      LECIT_COMPUTER_IMAGE: "lecit-computer",
      LECIT_WATCH_CRON: "0 3 * * *",
      LECIT_LIBRARY: "true",
    });
  });

  it("gives a microVM the published image in place of a local Docker one", () => {
    const env = { LECIT_COMPUTER_IMAGE: "lecit-computer" };
    expect(serverEnv(env, empty, cipher, "/msb")).toMatchObject({
      LECIT_MSB: "/msb",
      LECIT_COMPUTER_IMAGE: "ghcr.io/anukchat/licit-computer:latest",
    });
    expect(serverEnv(env, empty, cipher).LECIT_COMPUTER_IMAGE).toBe("lecit-computer");
  });

  it("never shows a key and removes one saved as empty", () => {
    const saved = { model: "openai/b", secrets: { OPENAI_API_KEY: "locked:sk" } };
    expect(JSON.stringify(view(base, saved, true))).not.toContain("sk");
    const change = {
      model: "openai/b",
      computer: false,
      library: false,
      watch: "0 * * * *",
      secrets: { OPENAI_API_KEY: "" },
    };
    expect(applyChange(saved, change, cipher).secrets).toEqual({});
  });

  it("imports only the settings it knows from a .env file", () => {
    const env = { FREEAI_API_KEY: "f", DATABASE_URL: "postgres://x", LECIT_LIBRARY: "true" };
    expect(changeFromEnv(env, view(base, empty, true))).toEqual({
      model: "anthropic/a",
      computer: false,
      library: true,
      watch: "0 * * * *",
      secrets: { FREEAI_API_KEY: "f", DATABASE_URL: "postgres://x" },
    });
  });
});
