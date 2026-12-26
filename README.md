# Lecit

A persistent legal agent: it answers from official sources, cites the exact passage, and watches those sources for change. The first topic is US federal information returns (Form 1099).

## Run

```sh
cp .env.example .env   # set the model and its key
docker compose up
```

Open http://127.0.0.1:8787. Cited sources are checked every hour (`LECIT_WATCH_CRON`); an answer is redone only when a passage it cites is gone. There is no sign-in yet, so keep it on your own machine.

## Develop

```sh
docker compose up -d postgres
pnpm install
pnpm start             # builds the screens and serves them with the API
pnpm check             # lint, types, tests
```

## Layout

| Path                | Holds                                         |
| ------------------- | --------------------------------------------- |
| `apps/web`          | Screens                                       |
| `apps/server`       | API and the wiring that picks adapters        |
| `packages/domain`   | Legal data shapes and rules                   |
| `packages/ports`    | Interfaces and their contract tests           |
| `packages/core`     | Research over the source catalogue            |
| `packages/adapters` | Sessions, documents, sources, storage, checks |
