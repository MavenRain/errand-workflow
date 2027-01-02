# The review `ctxcat-review` in Errand: slice 1

The rules that turn recorded findings, verdicts and escalations into a report, and a replay that compares them with recorded reviews. Nothing here starts an agent. The Workflow `ctxcat-review` stays the way to make a review.

| File | What it is |
|---|---|
| `types.lang` | Types of a review, their words and JSON forms |
| `judge.lang` | The rules: keep, drop or hold, order, counts, status, reliability line, report, result object |
| `replay.lang` | Reads recorded reviews and compares |
| `pure-test.lang` | Tests without an agent |
| `build/` | Lists and results. Git ignores it |

Not there yet: input, diff, plan, prompts, evidence, join of findings, and the runner (slices 2 to 6).

## Commands

Check a file with `mcp__langc__check`. Run an entry with `mcp__langc__run`.

| Program and entry | What it does | Exit code |
|---|---|---|
| `pure-test.lang` `main` | 15 words of the Parley compiler, and samples | 0 passed, 1 failed |
| `pure-test.lang` `mutants` | Wrong copies of the rules. A law must refuse each one | 0 all refused, 1 one was not, 2 cannot read a file |
| `/Users/oobi/Documents/no-js-work/flow2/mutate-port.lang` `main DEST` | `repair-mutate` on a copy in the new folder DEST, because it takes no import from outside the project. 8 known survivors mean the same: 2 in `statusOf`, 6 in `escalates` | 0 ran, read the lines; 1 no copy, 2 no DEST |
| `replay.lang` `list` | Finds the recorded reviews of all sessions. Writes `build/files.jsonl` and `build/runs.jsonl` | 0 written, 2 no answer |
| `replay.lang` `level1 [FROM COUNT]` | Compares each review of that list. Writes `build/level1.jsonl`. With FROM (first is 0) and COUNT only a part | 0 all with today's rules are equal, 1 one of them is not, 2 no answer |
| `replay.lang` `facts` | Sizes from journals and transcripts. Writes `build/parts.jsonl` | 0 written, 2 no answer |
| `replay.lang` `one FILE` | Level 1 for one run file or one saved result | 0 equal, 1 different, 2 not readable or not this form |

Run `list` before `level1` and `facts`. No entry prints or saves the text of a finding, a prompt, a diff or a reply.

`list` uses `/Users/oobi/.cargo/bin/fd` to enumerate run files once. It checks for one row per file before replacing the saved lists. A failed scan or reader exits with code 2 and leaves the previous results in place. For `facts`, a missing transcript directory is allowed. An unreadable directory or file is an error.

## Groups

- `ctxcat-review`: started by name. `today, by script`: its script is equal to today's `ctxcat-review.js`. `old, by script`: it is different.
- `review-launch`: started with the script of `prepareFile`. Its script does not show the rules, so the start time decides. `today, by time`: started at 2026-12-26 13:11:46 UTC or later. `old, by time`: before it.

## Numbers of `list`

- `today's form`: the result has all fields that level 1 needs. `stop`: the review stopped before the first agent. `old form`: a result without these fields. `no result`, `pending`, `unreadable`: named one by one with the run ID.
- `complete packet`: folder, diff text, and the offsets of each file are there.
- `lines` must be equal to `run files`. If not, a file was left out.

## Numbers of `level1`

- `equal`: status, reliability line, gaps, unresolved, survivors, five counts, order of the escalations, and the report are as the rules say. `different`: the names of the fields follow. `unreadable`: the first field without today's form follows.
- Inside one batch of Escalate the order of the answers is free.
- Report texts are compared with single blanks.
- Not compared: `counts.sweep`, `find`, `sizeClass`, `diffSource`, `bundlePath`, `ciProbe`, and the line of the report with the changed files. The input for them is not in a result.

## Numbers of `facts`

- `finder replies`: replies of `find:` agents. `with more than 7` and `largest` count their findings.
- `largest ... bytes`: the largest prompt without the frame of the Workflow tool.
