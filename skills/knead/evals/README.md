# The Knead skill's eval

It asks two things. Does an agent reach for the skill when nobody names Knead, and does a screen come out better with it than without?

The prompts are in `prompts.json`, the recorded runs in `results.json`. `harness.test.mjs` is part of `bun run test` and never calls an agent.

## What the last run found

Knead 0.1.0-next.9, December 2026. One run per prompt, so read these as signs, not rates.

| | Claude Code | Codex |
| --- | --- | --- |
| Tuned trigger prompts | 9 of 9 | 9 of 9, after 8 of 9 under the first name |
| Held-back trigger prompts | 7 of 7 | 7 of 7 |
| With the skill: template used, no part made by hand | 3 of 3 | 3 of 3 |
| With the skill: no raw colours, theme left alone | 3 of 3 | 2 of 3 |
| Without the skill: template used, no part made by hand | 1 of 3 | 0 of 3 |

The Codex miss repainted the theme. The skill's theme step was rewritten after it, and the later screens left the theme alone, but that prompt has not been run again.

## Run it

Runs use the signed-in Claude Code and Codex subscriptions, so nothing starts them for you. Point `KNEAD_EVAL_DIR` at an empty folder outside any repo.

```sh
export KNEAD_EVAL_DIR=C:/eval
node skills/knead/evals/run.mjs trigger --agent claude --set tuned
node skills/knead/evals/run.mjs trigger --agent codex --set held-back
node skills/knead/evals/run.mjs screen --agent codex --arm with
node skills/knead/evals/run.mjs screen --agent codex --arm without
node skills/knead/evals/run.mjs judge --agent codex --arm with
```

Each run gets a new repo, with the skill copied into that repo's own skill folder. A run writes a line to `results.jsonl` there and its transcript to `logs`. Copy the lines that matter into `results.json`, and leave transcripts and paths out.

## How a run is judged

- **Trigger.** The run stops when the agent loads the skill or edits a file without it. A prompt passes when loading matches `expect`. Change the skill's name and description only against the `tuned` prompts; `held-back` ones show whether the wording carries over. Once you have tuned against a held-back prompt, move it to `tuned` and write a new one.
- **Screen.** `judge.mjs` reads the finished source. It checks that the template is imported and used, and lists markup or class names that stand for a part Knead has, raw colours and raw sizes. It also runs the repo's type check and build. The judge can't see everything, so look at the page as well and record that under `seen`.

## What keeps the comparison fair

- Claude Code runs with `--setting-sources project` and no MCP servers, so the user's instructions, skills and plugins stay out.
- Codex runs with `--ignore-user-config` and without apps, plugins, hooks or memories, because the user's setup connects Knead's own showcase. It still reads `~/.codex/AGENTS.md` and the skills in `~/.agents/skills`. If either one starts to mention Knead, as it will once this skill is installed there, the without-skill runs no longer show a baseline.
- The screen repos already depend on Knead in both arms, so "without" means without the skill, not without the package.
- Neither agent gets a flag that skips permissions or the sandbox. On Windows, Codex needs `prefer_mxc` for its sandbox to start without the user's config.
