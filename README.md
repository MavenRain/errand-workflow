# errand-workflow

Write a Claude Code Workflow as Errand data. The library catches unknown names, nullable results, wrong agent tiers, unfilled slots and unbounded loops before generating JavaScript. Edit the `.lang` source and regenerate the `.js` file.
Use it to coordinate multiple agents and process their replies. Workflow scripts cannot read files or run commands.

**Setup** requires Errand at `~/.local/bin/langc`. From a fresh checkout, run `langc run test/relocate.lang main "$PWD" "$HOME"` to update absolute paths in this guide, examples and tests. It verifies all six generated files before updating their source footers. Use a disposable copy to keep your working tree clean. Prompt fixtures retain their original project paths.

## The smallest complete program

Write two files in one folder. `/ABS` is the absolute path of your folder; put the real path in the last line. The import stays absolute.

```errand build-rounds.lang
import "/Users/oobi/Documents/errand-workflow/flow.lang"
import "/Users/oobi/Documents/errand-workflow/publish.lang" (publish, onInt)

def tReply : Ty := closed (tObj [need "status" (tEnum ["CONTINUE", "DONE"]), need "handoff" (about "path of the hand-off file" tText)])

def flow : Flow := workflow "build-rounds" "Builds a task in up to 3 rounds" [title "Build" "one builder at a time"] (tObj [need "task" tText]) [
  keep "last" (tMaybe tReply) noValue,
  rounds "round" 3 [
    ask "reply" [label (say "build:[[round]]"), phase "Build", crew "wf-builder" "opus" "xhigh", schema tReply]
      (file "build.txt" [own "args.task", own "round", put "last" (json (v "last"))]),
    ifNull "reply" [done (obj [put "error" (say "round [[round]] gave no reply"), own "last"])],
    set "last" (v "reply"),
    log (say "round [[round]]: [[reply.status]]"),
    when (same (v "reply.status") (lit "DONE")) [stop]],
  done (obj [put "error" noValue, own "last"])]

def main : Entry := entryOf 8000000 0 (publish "/ABS/build-rounds.lang" flow) onInt
```

```text build.txt
Do the next part of this task:
[[task]]

This is round [[round]] of 3. The agent before you returned this (null for the first agent):
[[last]]
```

| Command | Effect |
|---|---|
| `langc run /ABS/build-rounds.lang main check` | checks, writes nothing |
| `langc run /ABS/build-rounds.lang main` | checks, writes `/ABS/build-rounds.js` |
| `langc run /ABS/build-rounds.lang main /OTHER/out.js` | checks, writes the other file |

Launch the result with the Workflow tool: `scriptPath` = `/ABS/build-rounds.js`, `args` = `{"task": "..."}`. Give args as an object, not as text. A wrong field stops the run before the first agent.

## The words

The examples of the tables use these variables. Each example is tested in a program of its own.

```errand common.lang
import "/Users/oobi/Documents/errand-workflow/flow.lang"

def tItem : Ty := closed (tObj [need "id" tText, need "file" tText, need "score" tInt, need "kind" (tEnum ["a", "b"]), opt "note" tText])
def tFound : Ty := closed (tObj [need "items" (maxItems 7 (tList tItem))])
def tArgs : Ty := tObj [need "task" tText, need "items" (tList tItem), opt "note" tText]
```

The program. Without `agentCap` the cap is 56 agents.

| Program | Example |
|---|---|
| workflow, title | `workflow "find-bugs" "Finds bugs" [title "Find" "one agent"] tArgs [startPhase "Find", done noValue]` |
| titleOn, noArgs | `workflow "find-bugs" "Finds bugs" [titleOn "Find" "one agent" "sonnet"] noArgs [startPhase "Find", done noValue]` |
| whenToUse, agentCap | `whenToUse "Before a release" (agentCap 20 (workflow "find-bugs" "Finds bugs" [title "Find" "one agent"] tArgs [done noValue]))` |

Agents and prompts. A slot `[[name]]` in the text gets its value from `put` or `own`. Two calls must not have the same label: inside `rounds`, `inTurn`, `fanOut` and `pipe` a label needs a slot that changes, for example `say "look:[[x.id]]"`.

| Step | Example | Meaning |
|---|---|---|
| ask | `ask "found" [label (lit "find:bugs"), phase "Find", crew "wf-reviewer" "sonnet" "high", schema tFound] (say "Find bugs in [[args.task]]")` | one agent; `found` is null when it fails. Without `schema` the reply is text |
| askWhy | `askWhy "got" [label (lit "find:bugs"), phase "Find", crew "wf-reviewer" "sonnet" "high"] (lit "Find bugs"), log (orElse (v "got.error") (lit "no error"))` | `got.reply`, and `got.error` = the reason of a failure |
| worktree, remark | `ask "fix" [label (lit "fix:a"), phase "Find", crew "wf-builder" "opus" "xhigh", worktree, remark "one writer"] (lit "Fix it")` | a git worktree of its own; a comment in the script |
| phaseFrom | `helper "look1" [need "p" tPhase] [ask "r" [label (lit "find:x"), phaseFrom "p", crew "wf-reviewer" "sonnet" "high"] (lit "Look"), done (v "r")], call "x" "look1" [lit "Find"]` | the phase is a parameter of a helper; its type is `tPhase` |
| child, byPath | `child "audit" (byPath "/ABS/audit.js") 10 tFound (obj [own "args.task"])` | another workflow, with a share of 10 agents of the cap; the share arrives there as the args field `wfCap` |
| byName, foreign | `child "audit" (foreign (byName "old-audit")) 10 tAny (obj [own "args.task"])` | one that this library did not make: its share is declared, not enforced |

Order, loops, parallel. The last step of each body is `done`. A list after `=>` needs parentheses. The cap of `fanOut`, `inTurn` and `pipe` is a plain number; for a number from args, cut the list first: `slice (num 0) (v "n") LIST`.

| Step | Example | Meaning |
|---|---|---|
| val | `val "n" (countOf (v "args.items"))` | a name for a value |
| keep, set | `keep "last" (tMaybe tText) noValue, set "last" (v "args.task")` | a variable that can change, only in the same function body |
| when, whenElse, ifNull | `when (gt (countOf (v "args.items")) (num 7)) [log (lit "many")]`; `whenElse (given "args.note") [log (v "args.note")] [log (lit "no note")]`; `ifNull "args.note" [done noValue]` | after `ifNull` with `done`, the value is not null |
| rounds, stop | `rounds "round" 3 [log (say "round [[round]]"), when (gt (v "round") (num 1)) [stop]]` | 1 to 20 rounds, counted from 1 |
| par, branch | `par [branch "a" [done (lit "x")], branch "b" [done (num 1)]]` | at the same time; each name is a result that can be null |
| fanOut | `fanOut "parts" "x i" 7 (v "args.items") [done (v "x.id")]` | one body for each item, at most 7; the others go to `run.dropped` |
| inTurn | `inTurn "turn" "x i" 7 (v "args.items") [log (v "x.id"), when (gt (v "i") (num 3)) [stop]]` | one item after the other, at most 7; the others go to `run.dropped`; `stop` ends it, and a result goes out with `set` |
| pipe, stage | `pipe "checks" "x" 3 (v "args.items") [stage "one" [done (v "x.id")], stage "two" [done (v "one")]]` | the stages of one item, one after the other; a null ends the item |
| helper, call | `helper "head" [need "t" tText] [done (clip 80 (v "t"))], call "short" "head" [v "args.task"]` | a function, at the top level, before its first call |
| startPhase, log, done | `startPhase "Find", log (say "task: [[args.task]]")`; `done (obj [own "args.task"])` | `phase` is an option of ask, `startPhase` is the step |

Types, for args, `schema` and `keep`. A missing `opt` field of args is null from the start, also in `spread (v "args")`. A missing field of a reply is null in `put`; a `spread` of the reply adds no key for it. The `schema` of an agent must be an object (`tObj`) at the top. `schemaKey` is only for such a schema: args are checked for their type only, so use `maxOf` for a lower limit, `minOf` for an upper limit, or `when`.

| Type | Example |
|---|---|
| plain types | `tText`; `tInt`; `tNumber`; `tBool`; `tNull`; `tAny`; `tNever` |
| tEnum, tList, tMap, tMaybe, tEither | `tEnum ["DONE", "CONTINUE"]`; `tList tInt`; `tMap tInt`; `tMaybe tText`; `tEither [tText, tInt]` |
| tObj, need, opt, closed | `closed (tObj [need "id" tText, opt "note" tText])` |
| about, maxItems, schemaKey | `about "absolute path" tText`; `maxItems 7 (tList tText)`; `schemaKey "minLength" (jsonInt 1) tText` |

Values. A value that can be null must go through `given`, `orElse`, `ifNull` or `notNull` before you use its fields.

| Value | Example | Meaning |
|---|---|---|
| lit, say, fill | `lit "a"`; `say "[[args.task]]!"`; `fill "over: [[ids]]" [put "ids" (lit "a")]` | `lit` has no slots, `say` takes variables, `fill` takes `put` too; in Errand text write `\{` for a brace |
| file, put, own | `file "build.txt" [put "task" (v "args.task"), put "round" (num 1), put "last" (lit "none")]` | a prompt file in the folder of the program, its name only letters, digits, `-` and `_` before `.txt`; `own "args.task"` = `put "task" (v "args.task")` |
| num, flag, noValue | `num 3`; `flag true`; `noValue` | |
| v, get, given | `v "args.task"`; `get "id" (orElse (firstOf (v "args.items")) (obj [put "id" (lit "none")]))`; `given "args.note"` | `given` = it is not null |
| trust | `trust tInt (v "args.task")` | you promise the type, nothing checks it |
| obj, spread, listOf | `obj [spread (v "args"), put "n" (num 1)]`; `listOf [num 1, num 2]` | a key two times needs a `spread` between; the first gives the place, the last the value |
| table, look | `look (table [put "a" (num 0), put "b" (num 1)]) (lit "a")` | `rowsOf (table [...])` gives a list to loop over |
| same, differ, lt, le, gt, ge | `same (v "args.task") (lit "a")`; `differ (v "args.task") (lit "a")`; `lt (num 1) (num 2)`; `le (num 1) (num 2)`; `ge (num 1) (num 2)` | not for null |
| add, sub, mul, minOf, maxOf, divUp, modOf | `add (num 1) (num 2)`; `sub (num 1) (num 2)`; `mul (num 1) (num 2)`; `minOf (num 1) (num 2)`; `maxOf (num 1) (num 2)`; `divUp (num 7) 3`; `modOf (num 7) 3` | |
| allTrue, anyTrue, isNot | `allTrue [flag true, isNot (flag false)]`; `anyTrue [flag true, flag false]` | |
| choose, orElse | `choose (given "args.note") (v "args.note") (lit "none")`; `orElse (v "args.note") (lit "none")` | |
| each, flatEach, keepIf | `each "x i" (v "args.items") (v "x.id")`; `flatEach "x" (v "args.items") (listOf [v "x.id"])`; `keepIf "x" (v "args.items") (gt (v "x.score") (num 5))` | `keepIf` filters, `keep` is a variable |
| mapOf, eachDo | `mapOf "x" (v "args.items") (v "x.id") (v "x.score")`; `eachDo "x" (v "args.items") [val "s" (v "x.score"), done (v "s")]` | no agent in `eachDo` |
| rowsOf | `each "r" (rowsOf (countBy "x" (v "args.items") (v "x.kind"))) (say "[[r.key]]: [[r.value]]")` | a map as a list of `key` and `value`; whole number keys come first, from small to large |
| someOf, every, findIn, uniqueBy, sumOf, countBy | `someOf "x" (v "args.items") (gt (v "x.score") (num 5))`; `every "x" (v "args.items") (gt (v "x.score") (num 5))`; `findIn "x" (v "args.items") (same (v "x.id") (lit "a"))`; `uniqueBy "x" (v "args.items") (v "x.id")`; `sumOf "x" (v "args.items") (v "x.score")`; `countBy "x" (v "args.items") (v "x.kind")` | `findIn` can be null |
| sortBy, sortDown | `sortBy "x" (v "args.items") (v "x.score")`; `sortDown "x" (v "args.items") (v "x.score")` | the key is a number or a text |
| notNull, countOf, append, hasItem | `notNull (listOf [v "args.note", lit "a"])`; `append (v "args.items") (v "args.items")`; `hasItem (listOf [v "args.task"]) (lit "a")` | `notNull` after a `fanOut`, before `each` |
| slice, take, drop, itemAt, firstOf, lastOf | `slice (num 0) (num 3) (v "args.items")`; `take 7 (v "args.items")`; `drop 7 (v "args.items")`; `itemAt (v "args.items") (num 0)`; `lastOf (v "args.items")` | an item can be null |
| shards | `shards (num 3) (v "args.items")` | lists for 3 agents; the number is rounded down, and a number below 1 gives one list |
| joinWith, splitOn, lower, trim, hasText, hasCount | `joinWith ", " (each "x" (v "args.items") (v "x.id"))`; `splitOn "," (v "args.task")`; `lower (v "args.task")`; `trim (v "args.task")`; `hasText "bug" (v "args.task")`; `hasCount "wrong" (v "args.task")` | `hasCount "wrong"` finds `3 wrong`, not `0 wrong` |
| json, jsonWide, clip, clipTail, clipMark | `clip 4000 (json (v "args.items"))`; `jsonWide 2 (v "args.items")`; `clipTail 4000 (v "args.task")`; `clipMark 4000 " (cut)" (v "args.task")` | `clipTail` keeps the end |
| budgetTotal, budgetSpent, budgetLeft | `budgetTotal`; `budgetSpent`; `budgetLeft` | tokens of the user's budget; the total is null when there is none |

A null from `ask`, `par`, `fanOut` or `pipe` is a normal case. Return details with `own "run.dead"`. `run.cap` is the agent limit and `run.agents` counts started agents. Two lists record failures and dropped work.

- `run.dead`: the label of each started call without a reply, with `: reason` when the runtime gave one. To know if one call failed, test its variable and not `run.dead`.
- `run.dropped`: the label of each call over the agent cap, and one sentence with a count for each loop over its cap. The sentence does not name the items; for a cap of 7, `drop 7 (v "args.items")` gives them.

## Agent types and tiers

The label and the agent type give the tier; the tier gives the one permitted model and effort. The first row that fits is the tier, so the order of the rows is important.

| Tier | When | Model, effort |
|---|---|---|
| builder | type `wf-builder` | opus xhigh |
| finder | the label has `find`, `lens`, `hunt` or `scan`, and no word of the judge row | sonnet high |
| reviewer | the label has `review`, `audit` or `critic`, or type `wf-reviewer`, and no word of the judge row | opus xhigh |
| closer | type `wf-closer` | sonnet high |
| verifier | type `wf-verifier` | opus xhigh |
| mechanical | type `wf-mechanical` | opus medium |
| judge | all others: the label has `verify`, `refute`, `adjudicat`, `judge`, `synth`, `escalat`, `fix`, `build` or `patch` | opus xhigh |

Only the first fixed text of the label counts, before its first slot. `wf-mechanical` with the label `scan:x` is a finder. The option `remark "[mechanical-tier-explicit]"` permits another model and effort for a mechanical call. Each tier accepts the remark with its own name, a reviewer also that of a finder, and a judge none. No remark permits sonnet for `wf-builder` or `wf-verifier`.

## Exit codes and complaints

| Exit | Case |
|---|---|
| 0 | `written`, `no change`, or with `check`: `clean`, or `clean, but` and what a run without `check` would find at the output file |
| 1 | complaints; the old output is unchanged |
| 2 | wrong argument, source path or prompt file, or a script that is too long (over 524288 bytes); the text tells which |
| 2 | the output file is not safe to replace: it has another source, no checksum, or was edited after it was generated (the checksum in its last line is wrong); or it is a link, a folder or read-only. Move an edit to the `.lang` file, then delete the output |
| other | langc refuses the source: a syntax or type error. The line is that of the `def` around the fault. Usual causes: a comma is missing in a list, or there is a value where a plain number is necessary (`rounds "round" 3`, not `num 3`). Put parts of a long flow in a `def` of their own (`def build : Flow := rounds ...`); then the line shows the part |

A complaint is one line: the place in the program, then the fault and what to do. Correct the first one and check again. Without its `ifNull` line the first program gives this:

```text complaint.txt
rounds round > log: reply can be null here; add ifNull "reply" before it, or use orElse
rounds round > when: reply can be null here; add ifNull "reply" before it, or use orElse
```

`rounds round > log` = in the body of `rounds "round"`, the step `log`. Three other complaints:

- `there is no rounds or inTurn to stop`: a `stop` in a `branch`, `fanOut`, `stage` or `helper` does not reach the loop around it.
- `par cannot start inside eachDo; use fanOut (at the same time) or inTurn (in order)`: `eachDo` only computes.
- `"n" is there two times`: use another name; in `obj`, a `spread` between the two puts is also possible.

## Test without agents

`compare.lang alone` runs the script on planned replies and compares the result. A reply list belongs to a label; `null` is a dead agent.

```json build-rounds.json
[{"name": "two rounds", "args": {"task": "T"}, "wantCalls": 2,
  "replies": {"build:1": [{"status": "CONTINUE", "handoff": "/a"}], "build:2": [{"status": "DONE", "handoff": "/b"}]},
  "want": {"error": null, "last": {"status": "DONE", "handoff": "/b"}}},
 {"name": "no reply", "args": {"task": "T"}, "replies": {"build:1": [null]}, "want": {"error": "round 1 gave no reply", "last": null}}]
```

| In a scenario | Meaning |
|---|---|
| `"want": {"threw": "TEXT"}` | the run must stop with exactly this message |
| `{"reject": "TEXT"}` in a reply list | the call fails with this reason |
| `"wantCalls": 2`, `"wantLog": ["LINE"]` | the number of agent calls, dead agents included; all lines of the log, in any order |
| the label `workflow:PATH` or `workflow:NAME` | the replies of a `child` |
| a label without a planned reply | gives null; the row names it in `unplanned`, and `good` can still be true |

`langc run /Users/oobi/Documents/errand-workflow/compare/compare.lang alone /ABS/build-rounds.js /ABS/build-rounds.json /ABS/test.js` writes a script; start it with the Workflow tool. It starts no agent and returns `good` with one row for each scenario. For a port of an old script, use `main ORIGINAL.js PORT.js SCENARIOS.json OUT.js`: both scripts run on the same replies, and the result has `same`.

## Limits

- Refused: more than 20 prompt files, more than 20 rounds, a cap over 56 in `fanOut`, `inTurn` or `pipe`, an `agentCap` over 1000, a nesting deeper than 64, a script over 524288 bytes, a prompt file over 200000 bytes, not in UTF-8 or with a carriage return.
- Never tried: more than 200 calls in one program, or a run with more than 4 real agents. `compare.lang` proves only the scenarios that you write. It does not show that an agent does what its prompt says.

Tests use Git, `~/.local/bin/errgrep`, `~/.cargo/bin/sd` and Node.js with `Array.prototype.toSorted`. After library changes, run `langc run test/gate.lang main` (use `fast` for a shorter check), then `langc run test/replay.lang gate`. Replay runs trusted local JavaScript with planned replies and no live agents. Both self-tests and the agent suite must each report exactly one deliberate failure called `wrong on purpose`.
