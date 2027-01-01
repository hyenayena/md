---
name: hub
description: Where the user's own instructions, skills and subagents for all of yena's models are kept, and how to write one. Use when the user wants every model to remember a rule, or wants a new skill or subagent, or asks why one does not show.
---

# The hub

One folder, `/data/md` in the container, for every model of yena:

| File | Holds |
|---|---|
| `YENA.md` | The user's instructions, read at the start of every chat |
| `skills/<name>/SKILL.md` | A skill of the user's |
| `agents/<name>.md` | A subagent |
| other folders, e.g. `projects/<name>` | Knowledge: closed to subchats and teams until it is opened to them (`--know <folder>`), so one folder for one subject |

Show the user the text before you save it, and change nothing here that they did not ask for: it steers every later chat.

## A skill
- One skill does one kind of task. The head holds `name`, `description` and, when it needs console commands, `commands`
  (names separated by commas). A model without one of those commands does not see the skill.
- The description is all a model sees until it opens the skill. Say what it does and "Use when …", in words the user would
  use.
- The body holds only what a model would not know: the steps, the limits, the mistakes to avoid. Long material goes into
  files beside it, named in the body.
- A user's skill replaces a module's of the same name.

## Instructions
Short rules that hold for every task go to `YENA.md`. What is needed only for one kind of task is a skill, so it does not
fill every chat. A new skill or rule shows in the next chat.
