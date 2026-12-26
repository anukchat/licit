# Lecit

A persistent legal agent: it answers from official sources, cites the exact passage, and watches those sources for change. The first topic is US federal information returns (Form 1099).

## Run

```sh
cp .env.example .env   # set the model and its key
docker compose up
```

Open http://127.0.0.1:8787. Cited sources are checked every hour (`LECIT_WATCH_CRON`); an answer is redone only when a passage it cites is gone. There is no sign-in yet, so keep it on your own machine.

## Desktop app

The same screens in a window, with an embedded Postgres (PGlite), so it needs no Docker and no database server.

```sh
pnpm install
pnpm desktop           # build and open
pnpm desktop:dist      # installer for this OS in apps/desktop/release
```

`pnpm desktop` uses the `.env` file in the repository. **Settings** (in the sidebar, or Cmd or Ctrl + `,`) shows what is running and changes the model, keys, the agent's computer and how often sources are checked, or imports them from a `.env` file; saved keys are encrypted with the system keychain and override the environment. Settings opens by itself when the app cannot start. The server log is `server.log` in the app's data folder. On macOS the app keeps checking sources after the window closes, until you quit.

The law library is off by default. The built-in database starts empty, so to search a loaded library, turn it on under **Settings > Law library** and enter the address of the Postgres that holds it.

## The agent's computer

The agent can have a machine of its own with a shell, files, a browser (agent-browser on Chromium, or CloakBrowser when `CLOAKBROWSER_LICENSE_KEY` is set) and the LiteParse document parser. Lecit works without it.

The desktop app runs it as a microVM with [microsandbox](https://github.com/superradcompany/microsandbox) on Apple Silicon Macs and on Linux with KVM, so Docker is not needed. Turn it on in Settings and download it there. The download comes from `ghcr.io/anukchat/licit-computer`, which the `computer` workflow publishes from `main`. Elsewhere it uses Docker.

With `pnpm start` it runs in Docker, or as a microVM when `LECIT_MSB` names the msb program. It does not work inside `docker compose up`.

```sh
docker build -t lecit-computer computer
LECIT_COMPUTER_IMAGE=lecit-computer pnpm start
```

## Develop

```sh
docker compose up -d postgres
pnpm install
pnpm start             # builds the screens and serves them with the API
pnpm check             # lint, types, tests
pnpm eval              # scores the model in .env against evals/cases.json
pnpm check:readers f   # reads files and reports any text or numbering lost
pnpm extract f id      # facts from one section or paragraph of a file, using the model in .env
pnpm library load f...   # store files as provisions; search, read and ask them (LECIT_LIBRARY=true for the app)
pnpm library index       # read for meaning any files stored without it
pnpm eval:recall f.json  # share of each question's needed sections that search reaches
```

## Layout

| Path                | Holds                                                          |
| ------------------- | -------------------------------------------------------------- |
| `apps/web`          | Screens                                                        |
| `apps/server`       | API and the wiring that picks adapters                         |
| `apps/desktop`      | Electron shell that runs the server and opens the screens      |
| `computer`          | Image of the agent's computer                                  |
| `packages/domain`   | Legal data shapes and rules                                    |
| `packages/ports`    | Interfaces and their contract tests                            |
| `packages/core`     | Research over the source catalogue, fact extraction            |
| `packages/adapters` | Sessions, readers, extraction, storage, jobs, checks, computer |
