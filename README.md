# Lecit

A persistent legal agent: it answers from official sources, cites the exact passage, and watches those sources for change. Today it covers US federal tax: Title 26 of the US Code and of the Code of Federal Regulations, Public Law 119-21, and the Form 1099 instructions.

## How an answer is found

1. **Read.** Each file (US Code XML, eCFR XML, bill XML, HTML, PDF, Markdown, JSON) is turned into one tree of parts, keeping the law's own numbering.
2. **Split and link.** Each provision is stored in Postgres with its address, heading path, tags and the provisions it cites. A small model on your machine stores what each passage means.
3. **Find.** A question is searched by words and by meaning. A decision model (Jev) also walks the law's table of contents, keeping the likeliest headings at each level.
4. **Order.** Jev scores what both found, and the best are returned.
5. **Answer.** The agent reads provisions, then submits claims that each cite numbered blocks. A claim stays unverified unless the cited words support it, hold its amounts and years, and no later law replaced them.

Tags and model scores rank results; they are never cited as law.

## What works and what does not

- Search finds 66% of the sections a full answer needs in its first ten results (50 core questions in `evals/tax-questions.json`, 26 December 2026). Without the table of contents walk it was about half that.
- Full answers in the app are not reliable yet. In the first test runs none was complete and fully supported. The free model used is a large part of this.
- `LECIT_LINKS=true` also follows cross-references. It finds more in the first sixty results but not clearly in the first ten, so it is off.
- There is no sign-in, so keep it on your own machine.
- The test answers have not been checked by a tax professional.

## Set up on a new machine

You need Node 22.19 or later, pnpm 10.28 (`corepack enable`), and Postgres 16 (Docker is the easy way).

```sh
git clone -b claude/project-thread-nnkyx1 https://github.com/anukchat/licit.git
cd licit
pnpm install
cp .env.example .env
docker compose up -d postgres
```

In `.env`, which is never committed:

| Setting                               | What for                                                                                     |
| ------------------------------------- | -------------------------------------------------------------------------------------------- |
| `LECIT_MODEL` and that provider's key | the model that writes answers                                                                |
| `JEV_API_KEY`                         | search order, the table of contents walk and answer checks ([TypeSafe](https://typesafe.ai)) |
| `LECIT_LIBRARY=true`                  | lets the agent use the law library                                                           |

## Load the law library

The law is not in the repository. Download it from its publishers (about 150 MB), then load and index it once.

```sh
mkdir -p data/law && cd data/law
curl -O https://uscode.house.gov/download/releasepoints/us/pl/119/162not155/xml_usc26@119-162not155.zip
unzip xml_usc26@119-162not155.zip
curl -o cfr26.xml https://www.govinfo.gov/bulkdata/ECFR/title-26/ECFR-title26.xml
curl -O https://www.govinfo.gov/content/pkg/PLAW-119publ21/uslm/PLAW-119publ21.xml
curl -o i1099mec.html https://www.irs.gov/instructions/i1099mec
curl -o i1099gi.html https://www.irs.gov/instructions/i1099gi
cd ../..
pnpm library load data/law/usc26.xml data/law/PLAW-119publ21.xml data/law/i1099mec.html data/law/i1099gi.html
pnpm library load data/law/cfr26.xml --section /us/usc/t26
pnpm library index    # catches up anything loaded without meaning
```

Loading reads each passage for meaning as it goes, so allow about 45 minutes. It comes to about 243,000 passages and 800 MB in Postgres. A newer US Code release has a different address, listed on the download pages of [uscode.house.gov](https://uscode.house.gov/).

## Run the web app

```sh
pnpm start
```

Open http://127.0.0.1:8787. Cited sources are checked every hour (`LECIT_WATCH_CRON`); an answer is redone only when a passage it cites is gone. `docker compose up` runs the app and Postgres together in containers.

## Run the desktop app

The same screens in a window.

```sh
pnpm desktop           # build and open
pnpm desktop:dist      # installer for this OS in apps/desktop/release
```

It reads the repository's `.env`. Its built-in database (PGlite) starts empty, so to use the law library keep the Postgres above running: `DATABASE_URL=postgres://lecit:lecit@127.0.0.1:5432/lecit` and `LECIT_LIBRARY=true`, or set both under **Settings > Law library**.

Answer cards and the side panel that shows a cited page need `LECIT_LIBRARY=true`; eCFR pages and public-law PDFs are fetched live for it.

**Settings** (in the sidebar, or Cmd or Ctrl + `,`) changes the model, keys, the agent's computer and how often sources are checked; saved keys are encrypted with the system keychain and override the environment. The server log is `server.log` in the app's data folder. On macOS the app keeps checking sources after the window closes, until you quit.

## The agent's computer

The agent can have a machine of its own with a shell, files, a browser (agent-browser on Chromium, or CloakBrowser when `CLOAKBROWSER_LICENSE_KEY` is set) and the LiteParse document parser. Lecit works without it.

The desktop app runs it as a microVM with [microsandbox](https://github.com/superradcompany/microsandbox) on Apple Silicon Macs and on Linux with KVM, so Docker is not needed. Turn it on in Settings and download it there. The download comes from `ghcr.io/anukchat/licit-computer`, which the `computer` workflow publishes from `main`. Elsewhere it uses Docker.

With `pnpm start` it runs in Docker, or as a microVM when `LECIT_MSB` names the msb program. It does not work inside `docker compose up`.

```sh
docker build -t lecit-computer computer
LECIT_COMPUTER_IMAGE=lecit-computer pnpm start
```

## Develop and measure

```sh
pnpm check                                # lint, types, tests
pnpm eval                                 # scores the model in .env against evals/cases.json
pnpm eval:search                          # one right section per question, from evals/search.json
pnpm eval:recall evals/tax-questions.json # share of each question's needed sections that search reaches
pnpm check:readers f                      # reads files and reports any text or numbering lost
pnpm extract f id                         # facts from one section of a file, using the model in .env
```

Tune on `evals/search.json` only; `evals/tax-questions.json` is for measuring.

## Layout

| Path                | Holds                                                           |
| ------------------- | --------------------------------------------------------------- |
| `apps/web`          | Screens                                                         |
| `apps/server`       | API and the wiring that picks adapters                          |
| `apps/desktop`      | Electron shell that runs the server and opens the screens       |
| `computer`          | Image of the agent's computer                                   |
| `evals`             | Test questions                                                  |
| `packages/domain`   | Legal data shapes and rules                                     |
| `packages/ports`    | Interfaces and their contract tests                             |
| `packages/core`     | Research over the source catalogue and library, fact extraction |
| `packages/adapters` | Sessions, readers, extraction, storage, jobs, checks, computer  |
