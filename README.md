# md

The central hub of Markdown files for yena's agents: one place for instructions, subagents and skills that every agent module can use.

| | |
|---|---|
| Category | `storage` |
| Commands | none |
| Depends on | nothing |
| Data | the hub itself, `<YENA_DATA>/md` (`.yena/md` locally, `/data/md` in the container) |
| Not exported | `.mcp.json` (an MCP server config may hold tokens); the rest of the hub is exported |
| For other modules | `src/public.ts` |

## What the hub holds

| Path in the hub | What it is |
|---|---|
| `YENA.md` | Your instructions for every model, see [Instructions](#instructions) |
| `SOUL.md`, … | Other texts agents can inherit |
| `agents/*.md` | Subagents |
| `skills/<name>/SKILL.md` | Your skills, see [Skills](#skills) |

On load the module makes sure the hub exists, with the folders `agents/` and `skills/`.

## Instructions

`YENA.md` holds your instructions for every model. Each provider shows it to its model under the name that model knows:

| Provider | Name the model sees |
|---|---|
| claude | `CLAUDE.md` |
| gemini | `GEMINI.md` |
| grok | `AGENTS.md` |

- **The names are aliases.** They exist only for the model: the hub holds no file, link or copy with them, and a change always lands in `YENA.md`.
- **An older hub** has `CLAUDE.md` instead. On load the module renames it to `YENA.md`, content untouched. With both files there it touches neither: `YENA.md` counts, and the log warns (`two instruction files in the hub`).
- **Going back** to an older yena needs the old name again: `mv YENA.md CLAUDE.md` in the hub.

## Skills

One set of skills for every model: those of the installed modules (manifest `skills`) and yours in the hub. Yours counts before a module's of the same name. Each model reads the same files the way it knows, and nothing is copied for it:

| Provider | How the model reads a skill |
|---|---|
| claude | Claude Code's own Skill tool |
| gemini | `activate_skill` of yena's console |
| grok | `skill` of yena's console |

## How agent modules use it

Agent modules depend on `md` and link to the hub instead of keeping their own copies. For example, `claude`:

- makes `<YENA_DATA>/claude/md` a symlink to `../md`;
- points its `config/agents` and `config/skills` into the hub.

## Knowledge

Every other folder of the hub is knowledge, `projects/<name>` too (the docs of a project). Your own chats read all of it. A chat that works for another (`subchat`, `team`) reads none until whoever gives the work opens a folder to it by name: `--know projects/app,guides`. So keep what belongs together in one folder.

## For other modules

Import `src/public.ts`. Other modules never build the hub path themselves.

| Export | What it gives |
|---|---|
| `hubDirFor(moduleDataDir)` | The hub's path, from the caller's own data folder |
| `ensureHub` | Creates the hub when it is missing |
| `HUB_SHARED` | What of the hub every chat reads, also one that works for another: the instructions, agents, skills, commands and output styles |
| `HUB_DIRS` | The folders the hub always has |
| `adoptInstructions(hub)` | The rename above |
| `instructionsFile(hub)` | The file to read: the old name only while it could not be renamed |
| `readInstructions({hub, deny, followLink, notice})` | The text: the first 64 KB, no `@file` imports, no link unless `followLink`. A deny on `YENA.md` or on the old name keeps it out |
| `editInstructions({hub, from, to, dry})` | Replaces one piece of the file, never through a link. For providers whose own tools cannot reach the hub: gemini and grok |
| `listSkills({hub, modules, deny, allowed})` | The skills' names and descriptions, without those that need a console command `allowed` refuses, and without those with `disable-model-invocation: true`. For gemini and grok, like the next one |
| `readSkill(sources, name, file?)` | The text of a skill without its head, or another file of its folder: at most 100 KB, never outside the folder, a hidden file or a path the rules close. Claude's names of the console tools become the plain ones |

## Code

`src/index.ts` is the plugin entry (`runtime: "node"`); `src/hub.ts` holds `hubDir`, `ensureHub` and `HUB_DIRS`; `src/instructions.ts` holds the instructions, `src/skills.ts` the skills.
