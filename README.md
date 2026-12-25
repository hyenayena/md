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
| `CLAUDE.md`, `SOUL.md`, … | Instructions every agent can inherit |
| `agents/*.md` | Subagents |
| `skills/<name>/SKILL.md` | Skills |

On load the module makes sure the hub exists, with the folders `agents/` and `skills/`.

## How agent modules use it

Agent modules depend on `md` and link to the hub instead of keeping their own copies. For example, `claude`:

- makes `<YENA_DATA>/claude/md` a symlink to `../md`;
- points its `config/agents` and `config/skills` into the hub.

## For other modules

Import `src/public.ts`. Other modules never build the hub path themselves.

| Export | What it gives |
|---|---|
| `hubDirFor(moduleDataDir)` | The hub's path, from the caller's own data folder |
| `ensureHub` | Creates the hub when it is missing |
| `HUB_DIRS` | The folders the hub always has |

## Code

`src/index.ts` is the plugin entry (`runtime: "node"`); `src/hub.ts` holds `hubDir`, `ensureHub` and `HUB_DIRS`.
