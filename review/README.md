# The review `ctxcat-review` in Errand: slices 1 and 2

Slice 1: the rules that turn findings, verdicts and escalations into a report. Slice 2: the input check, the reading of the diff, and one packet and one bundle for each RUN. A replay compares both with recorded reviews. Nothing here starts an agent. The Workflow `ctxcat-review` stays the way to make a review.

| File | What it is |
|---|---|
| `types.lang` | Types of a review, their words and JSON forms |
| `judge.lang` | The rules: keep, drop or hold, order, counts, status, reliability line, report, result object |
| `input.lang` | Options and index to a packet, or the first stop text. A packet as text and back |
| `diff.lang` | Hunks, counts for each file, deletion-heavy, tripwires, symbols, file match, exact line |
| `snapshot.lang` | Keeps `RUN.packet.json` and `RUN.bundle.md` and reuses them |
| `replay.lang` | Reads recorded reviews and compares |
| `pure-test.lang`, `input-test.lang` | Tests without an agent, for `judge` and for `input` and `diff` |
| `snapshot-test.lang`, `fake-index.lang` | Test of `snapshot` with files, and its fake index program |
| `numbers-test.lang`, `fuel-test.lang`, `mutate.lang` | A second judge for the rounding, a limit of `readJson`, and `repair-mutate` for slice 2 |
| `build/` | Lists and results. Git ignores it |

Not there yet: plan, prompts, evidence, join of findings, and the runner (slices 3 to 6). `parley: false` is not ported: the input check stops with one line that says so.

## Commands

Check a file with `mcp__langc__check`. Run an entry with `mcp__langc__run`.

| Program and entry | What it does | Exit code |
|---|---|---|
| `pure-test.lang` `main` | 15 words of the Parley compiler, and samples | 0 passed, 1 failed |
| `pure-test.lang` `mutants` | 22 wrong copies of the rules. A law must refuse each one | 0 all refused, 1 one was not, 2 cannot read a file |
| `input-test.lang` `main` | 17 samples, also long ones: 2200 files, 4096 hunks, 8192 lines as JSON text | 0 passed, 1 failed |
| `input-test.lang` `mutants` | 93 wrong copies of slice 2. Run the two `mutants` entries separately | 0 all refused, 1 one was not, 2 cannot read a file |
| `snapshot-test.lang` `main` | 28 cases with files, one with the real `ctxcat-index` on a small repository in `build/` | 0 passed, 1 failed, 2 no fake index program |
| `snapshot.lang` `check RUN REPO [OPTIONS.json]` | Makes or reuses the packet of RUN and prints its numbers | 0 no stop, 1 a stop of the input check, 2 no answer, or another change for this RUN |
| `mutate.lang` `main DEST FILE` | Runs `repair-mutate` in a new folder DEST. FILE must be `types.lang`, `input.lang` or `diff.lang`. | 0 ran, 1 copy failed, 2 missing or extra argument, empty DEST, or unsupported FILE |
| `numbers-test.lang` `main` | 825 numbers, also each row of `lawRounded`, against `/usr/bin/printf` | 0 all equal, 1 one is not, 2 no answer |
| `/Users/oobi/Documents/no-js-work/flow2/mutate-port.lang` `main DEST` | `repair-mutate` on a copy in the new folder DEST, because it takes no import from outside the project. 8 known survivors mean the same: 2 in `statusOf`, 6 in `escalates` | 0 ran, read the lines; 1 no copy, 2 no DEST |
| `replay.lang` `list` | Finds the recorded reviews of all sessions. Writes `build/files.jsonl` and `build/runs.jsonl` | 0 written, 2 no answer |
| `replay.lang` `level1 [FROM COUNT]` | Compares each review of that list. Writes `build/level1.jsonl`. With FROM (first is 0) and COUNT only a part | 0 all with today's rules are equal, 1 one of them is not, 2 no answer |
| `replay.lang` `packets [FROM COUNT]` | Compares the preflight result of each complete packet. If both reviews proceeded, it also compares tripwires and finding locations. Writes `build/packets.jsonl` | 0 all current comparisons agree, 1 a current comparison differs, 2 a comparison is unavailable |
| `replay.lang` `facts` | Sizes from journals and transcripts. Writes `build/parts.jsonl` | 0 written, 2 no answer |
| `replay.lang` `one FILE` | Level 1 for one run file or one saved result | 0 equal, 1 different, 2 not readable or not this form |

Run `list` before `level1`, `packets` and `facts`. No entry of `replay.lang` prints or saves the text of a finding, a prompt, a diff or a reply.

`list` uses `/Users/oobi/.cargo/bin/fd` to enumerate run files once. It checks for one row per file before replacing the saved lists. A failed scan or reader exits with code 2 and leaves the previous results in place. For `facts`, a missing transcript directory is allowed. An unreadable directory or file is an error.

## A RUN

- RUN is a path outside REPO. `RUN.packet.json` and `RUN.bundle.md` hold the diff: delete them when the review is done.
- All starts with one RUN use one packet and one bundle. A second start with the same change says `packet reused`.
- Another change in REPO, other options, or a changed byte in the packet or the bundle: exit 2, and the text says what to do.
- After a start that ended halfway, the next start begins again or stops with exit 2. It never uses a packet and a bundle that do not belong together.
- A new start can replace `RUN.bundle.md` without a packet and remove `RUN.check.md`. Choose a RUN name that has no such files of your own. A failed cleanup stops the command with exit 2.
- Reuse requires the new index to name `RUN.check.md` and the saved packet to name `RUN.bundle.md`.
- Two starts with one RUN at the same time are not guarded.

## Where the input check differs from the workflow

- `parley: false` is a stop (see above).
- One half of a surrogate pair in a JSON text becomes U+FFFD, because an Errand text cannot hold it. It is no stop, but two names that differ only in such a half are one name here.
- `pr`, `repo` and `dir` that are no text: whole numbers up to 2^53 are written as in the workflow, other values keep their JSON text. This changes no stop.

As in the workflow: the last value of a name counts (`lawReadJson`, `lawTwoNames`), and numbers are rounded to 64 bits (`lawRounded`, `lawNearest`). 1000 rows that each have a name two times are read, 2000 end with `RUN_FUEL` (exit 125) and no packet (`fuel-test.lang` `main`).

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

## Reading the mutation report

Exit 0 means the runner finished. Each function has its own status. An `incomplete` result leaves a mutation unresolved.

The 2027-01-02 run had no unresolved mutations. These variants survived the selected laws.

- In `input.lang`, five affect nonnegative counts in `usedLines` and `groupStep` or the group size in `groupPlace`.
- In `diff.lang`, one changes a zero check on a nonnegative count in `testWire`.
- In `types.lang`, fifteen change the fast paths in `wholeOf` and `isExact`, equivalent boundary comparisons in `nearestWhole` and `lastBit`, or the early cutoffs in `roundedUp`.

## Comparing packets

The journal is needed only for findings from a finder or sweep. Replies must come from the same source, and finder replies must match any recorded hunk header. A missing reply, an unreadable required file, a pending result, or a rule the port cannot check makes the comparison unavailable, even for an older run. An unavailable comparison takes precedence over a difference.

## Numbers of `packets` (2027-01-02)

- 21 packets, 0 different: 15 `old, by script` (3 of them stops), 5 `old, by time`, 1 `today, by time`. The lines of 20, 47 and 3 findings are equal.
- No recorded packet has a tripwire, so only laws and samples test the tripwires.

## Numbers of `facts`

- `finder replies`: replies of `find:` agents. `with more than 7` and `largest` count their findings.
- `largest ... bytes`: the largest prompt without the frame of the Workflow tool.
