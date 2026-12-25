export const meta = {
  name: "review-no-rust-token-targets",
  description: "Review the uncommitted diffs that stop token targets from compiling Rust in 13 repos, then try to refute each finding",
  phases: [
    {
      title: "Review",
      detail: "four read-only reviewers, three or four repos each",
    },
    {
      title: "Verify",
      detail: "at most three verifiers over at most seven findings",
    },
  ],
};
const wfRun = { cap: 56, agents: 0, dead: [], dropped: [] };
const wfTake = (label, n) => {
  const free = wfRun.agents + n <= wfRun.cap;
  if (free) wfRun.agents += n;
  else {
    wfRun.dropped = [...wfRun.dropped, label];
    log("agent cap of " + wfRun.cap + " reached, not started: " + label);
  }
  return free;
};
const wfSettle = (p) => p.then((r) => ({ reply: r ?? null, error: null }), (e) => ({ reply: null, error: String(e?.message || e || "no message") }));
const wfStart = async (label, call) => {
  if (!wfTake(label, 1)) return { reply: null, error: "over the agent cap" };
  const got = await wfSettle(call());
  if (got.error !== null) log("agent " + label + " failed: " + got.error);
  if (got.reply === null) wfRun.dead = [...wfRun.dead, got.error === null ? label : label + ": " + got.error];
  return got;
};
const wfAsk = async (label, call) => (await wfStart(label, call)).reply;
const wfCapped = (name, cap, xs) => {
  if (xs.length > cap) {
    const text = name + ": " + (xs.length - cap) + " of " + xs.length + " items are over the cap of " + cap + " and were not started";
    wfRun.dropped = [...wfRun.dropped, text];
    log(text);
  }
  return xs.slice(0, cap);
};
const wfKind = (x) => (x == null ? "null" : Array.isArray(x) ? "a list" : typeof x === "object" ? "an object" : typeof x === "string" ? "text" : typeof x === "number" ? "a number" : "true or false");
const wfNeed = { string: "text", integer: "a whole number", number: "a number", boolean: "true or false", null: "null", array: "a list", object: "an object" };
const wfFits = (type, x) => (type === "integer" ? Number.isInteger(x) : wfKind(x) === wfNeed[type]);
const wfFirst = (texts) => texts.find((t) => t !== "") ?? "";
const wfFault = (s, x, at) => {
  if (s.anyOf) return s.anyOf.some((a) => wfFault(a, x, at) === "") ? "" : wfFault(s.anyOf[0], x, at);
  if (x === undefined) return at + " is missing";
  if (s.type && !wfFits(s.type, x)) return at + " is " + wfKind(x) + ", but " + wfNeed[s.type] + " is necessary";
  if (s.enum && !s.enum.includes(x)) return at + " is " + JSON.stringify(x) + "; use one of " + s.enum.join(", ");
  if (s.type === "array" && x.length > (s.maxItems ?? Infinity)) return at + " has " + x.length + " items, but at most " + s.maxItems + " are permitted";
  if (s.type === "array") return wfFirst(x.map((e, i) => wfFault(s.items ?? {}, e, at + "[" + i + "]")));
  if (s.type !== "object") return "";
  const props = s.properties ?? {};
  const more = Object.keys(x).filter((k) => !Object.hasOwn(props, k));
  if (s.additionalProperties === false && more.length > 0) return at + "." + more[0] + " is not known; the fields are " + (Object.keys(props).join(", ") || "none");
  const own = (k) => (Object.hasOwn(x, k) ? x[k] : undefined);
  const known = Object.keys(props).map((k) => (own(k) == null && !(s.required ?? []).includes(k) ? "" : wfFault(props[k], own(k), at + "." + k)));
  const others = typeof s.additionalProperties === "object" ? more.map((k) => wfFault(s.additionalProperties, x[k], at + "." + k)) : [];
  return wfFirst([...known, ...others]);
};
const wfArgs = (schema, given) => {
  const all = given ?? {};
  if (wfKind(all) !== "an object") throw new Error("args is " + wfKind(all) + ", but an object is necessary");
  const { wfCap, ...input } = all;
  if (wfCap !== undefined && !(Number.isInteger(wfCap) && wfCap >= 1 && wfCap <= 56)) throw new Error("args.wfCap must be 1 to 56");
  wfRun.cap = Math.min(wfRun.cap, wfCap ?? wfRun.cap);
  const fault = wfFault(schema, input, "args");
  if (fault !== "") throw new Error(fault);
  return { ...Object.fromEntries(Object.keys(schema.properties ?? {}).map((k) => [k, null])), ...input };
};
const wfByKey = (key, sign = 1) => (a, b) => {
  const x = key(a);
  const y = key(b);
  return x < y ? -sign : x > y ? sign : 0;
};
const wfShards = (n, xs) => {
  const k = Math.max(1, Math.min(Math.floor(n) || 1, xs.length));
  return xs.length === 0 ? [] : Array.from({ length: k }, (_, s) =>
    Array.from({ length: Math.ceil((xs.length - s) / k) }, (_, i) => xs[s + i * k]));
};
const wfLook = (m, k) => (Object.hasOwn(m, k) ? (m[k] ?? null) : null);
const argsSchema = { type: "object", properties: {}, additionalProperties: false };
const reviewSchema = {
  type: "object",
  properties: {
    repos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          repo: { type: "string" },
          state: { type: "string", enum: ["ok", "findings", "incomplete"] },
          rust_still_started_by: {
            type: "string",
            description: "targets or files that still start Rust, or none",
          },
          rust_files: { type: "integer" },
          hash_rows: { type: "integer" },
          hash_check_runs_in: { type: "string" },
          note: { type: "string" },
        },
        required: [
          "repo",
          "state",
          "rust_still_started_by",
          "rust_files",
          "hash_rows",
          "hash_check_runs_in",
          "note",
        ],
      },
    },
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          repo: { type: "string" },
          file: { type: "string" },
          line: { type: "integer" },
          severity: { type: "string", enum: ["broken", "weaker-test", "false-text", "minor"] },
          claim: { type: "string" },
          evidence: { type: "string" },
          fix: { type: "string" },
        },
        required: ["repo", "file", "line", "severity", "claim", "evidence", "fix"],
      },
      maxItems: 7,
    },
  },
  required: ["repos", "findings"],
};
const verdictSchema = {
  type: "object",
  properties: {
    verdicts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "integer" },
          verdict: { type: "string", enum: ["confirmed", "refuted", "unsure"] },
          reason: { type: "string" },
          fix: { type: "string", description: "the smallest correct fix, or none" },
        },
        required: ["id", "verdict", "reason", "fix"],
      },
    },
  },
  required: ["verdicts"],
};
const group1Prompt = [
  "REPOS:",
  "- cairn-lang (HEAD a56e602). Files: Makefile SPEC.md docs/PLAN.md docs/TOKEN-BASELINE.md docs/VALIDATION.md test/review.sh. Date of the last comparison 2026-11-01, from SPEC.md:49, commit 0175ef1. Untracked .kanon-* files are not part of the change.",
  "- lien-lang. Files: Makefile docs/TOKEN-BASELINE.md docs/VALIDATION.md test/review.sh. Date 2026-11-12, from /Users/oobi/Documents/lien-lang-work/s11/RECORD.md:669. This date is uncertain: check in /Users/oobi/Documents/lien-lang-work and in the repo whether a LATER Rust run is recorded (for example at the S16 close of 2026-11-20). Check also the new wording of docs/VALIDATION.md V21, which credits a 10-of-10 run to cairn-lang S15.",
  "- relay-lang (HEAD 68a9bec). Files: AGENTS.md Makefile docs/PLAN.md docs/TOKEN-BASELINE.md docs/VALIDATION.md test/review.sh. Date 2026-11-03.",
].join("\n");
const group2Prompt = [
  "REPOS:",
  "- permit-lang (HEAD 279f3c2). Files: Makefile docs/PLAN.md docs/TOKEN-BASELINE.md docs/VALIDATION.md test/review.sh. Date 2026-11-05.",
  "- accrue-lang (HEAD 1674bcc). Files: Makefile docs/TOKEN-BASELINE.md. Date 2026-11-05.",
  "- ratify-lang. Files: Makefile README.md AGENTS.md docs/TOKEN-BASELINE.md test/review.sh. Date 2026-11-11, INFERRED from commit 22caa70 (no run log was found): check whether the repo or /Users/oobi/Documents/ratify-lang-work supports or contradicts it, and whether the docs state it more firmly than the evidence allows.",
].join("\n");
const group3Prompt = [
  "REPOS:",
  "- pontoon-lang. Files: AGENTS.md Makefile README.md docs/MILESTONES.md docs/TOKEN-BASELINE.md test/review.sh test/tokcount.c. Date 2026-12-09. Untracked .kanon-replies/ is not part of the change.",
  "- gavel-lang (HEAD 18bd6e0). Files: Makefile README.md SPEC.md docs/PLAN.md docs/TOKEN-BASELINE.md docs/VALIDATION.md test/tokcount.c. Date 2026-12-11, from /Users/oobi/Documents/gavel-lang-work/s22/u6-baseline.out. docs/PLAN.md row A6 still says 10 of 10 as history.",
  "- tranche-lang. Files: AGENTS.md Makefile docs/TOKEN-BASELINE.md docs/VALIDATION.md docs/host/README.md test/gate.sh test/tokcount.c, changed test/tokens/{good,changed-bytes,langc-fail,python-fail}/g2-transfer.rc, and 8 deleted fixtures (g2-transfer.rs.out in those four folders, and all of test/tokens/rust-fail). Date 2026-11-26. Its tests have not finished yet, so read test/tokcount.c and the four fixtures with special care: which rows does the C code need, what happens with a missing Python output, an old 'rust 0' row, an empty folder, a duplicate row? Does removal of the rust-fail case remove the only test of some refusal that is still in the code?",
].join("\n");
const group4Prompt = [
  "REPOS:",
  "- quotient-lang. Files: AGENTS.md Makefile README.md docs/PLAN.md docs/TOKEN-BASELINE.md test/review.sh. Date 2026-12-12. 'make baseline' and 'make tokens' must not start Rust; halo2-check and plonky3-check may.",
  "- signet-lang. Files: Makefile docs/TOKENS.md docs/VALIDATION.md. Date 2026-12-17.",
  "- warrant-lang. Files: study/client.c study/README.md study/inputs.sha256. Date 2026-12-17. Check that study/inputs.sha256 has the right hash rows for the new files as far as you can tell by reading, that the C program still refuses a failed or wrong Python result, and that no other file that the lock covers was changed.",
  "- barter-lang: the main checkout is NOT changed, because docs/PLAN.md and docs/STATUS.md hold the unfinished edits of someone else. The change is the patch /private/tmp/claude-501/s/646254277951/scratchpad/barter-no-rust.patch (docs/STATUS.md, docs/TOKEN-BASELINE.md, test/tokens/check.c). A copy with the patch applied is /private/tmp/claude-501/s/646254277951/scratchpad/nrcopies/barter-lang-patch. Date 2026-12-20 UTC. Review the patch text and the patched copy.",
].join("\n");
const reviewPrompt = (slots) => [
  "You review uncommitted edits in several small language repos. You did not write them.",
  "",
  "" + slots.change,
  "",
  "" + slots.group,
  "",
  "" + slots.checks,
  "",
  "" + slots.tools,
].join("\n");
const changePrompt = [
  "THE CHANGE. The user asked that the token-count targets of these repos stop compiling Rust. Each repo compares the size of a program in its own language with the same program in Rust and in Python. Before, the token target compiled and ran the Rust programs to show that their outputs were the same. Now it must not start cargo or rustc.",
  "DECISIONS THAT ARE FIXED (not findings):",
  "- The Rust and Cargo files stay byte for byte as they were. They are still counted as text. A hash check covers them.",
  "- The docs say when the Rust outputs were last compared, and do not claim that they are compared now.",
  "- Python and langc programs still run and their outputs are still compared.",
  "- Dated history (records of past runs, old mutant lists, closed milestone rows) is not rewritten.",
  "- In signet-lang, warrant-lang and barter-lang the hash check runs only with the token comparison, not in 'make check'.",
  "- quotient-lang: halo2-check, plonky3-check and CARGO_TEST are outside the task and stay.",
  "- warrant-lang: two outdated text lines stay (the comment at Makefile:471-475 and one sentence at docs/TRUST.md:49), because the release lock kernel/LOCK.sha256 covers those files.",
  "- The edits are uncommitted in the main checkouts, on purpose.",
].join("\n");
const toolsPrompt = [
  "HOW TO READ. Use the Read tool for files (offset and limit for a file over 150 lines). Each Bash call must be exactly one command of this form, with no pipe, no ';', no '&&', no '||', no environment prefix and no '$( )':",
  "  /Users/oobi/Documents/errand-lang/build/langc run /private/tmp/claude-501/s/646254277951/scratchpad/nrmain.lang VERB ARGS",
  "Verbs:",
  "  diff REPO            git status, changed Rust or Cargo files (want none), token block against HEAD, then git diff HEAD -U1. It shows only the LAST 420 lines, so use 'part' for files that are cut.",
  "  part REPO FILE...    the diff of only these files (last 260 lines of each)",
  "  old REPO PATH        the text of PATH at HEAD (last 400 lines)",
  "  log REPO PATH        the last 20 commits that changed PATH, with dates",
  "  search REPO PATTERN GLOB LIMIT    case-insensitive regex search in REPO. Quote PATTERN and GLOB. GLOB \"*\" means all files.",
  "  cites REPO           citations FILE:LINE of the changed files, and the line ranges that changed (slow)",
  "REPO is a bare folder name such as lien-lang; the folder is /Users/oobi/Documents/REPO. A call that moves to the background sends a notice when it ends; do not start a second copy.",
  "You are READ-ONLY. Change no file, run no make target, run no git command that writes, make no network call, start no agent. Direct grep, rg, awk, sed, cat and git commands are refused by hooks: do not look for a way around a refusal. Another workflow is editing errand-lang and rampart-lang now: do not review those two.",
  "Limits: (7 findings max, 56 agents max).",
].join("\n");
const checksPrompt = [
  "WHAT TO CHECK in each repo, with evidence from the files themselves:",
  "1. Does any token target, 'make check' or CI file still start cargo, cargocho, rustc or a compiled Rust binary? Follow variables and scripts, also a C helper that starts processes. Look for variables, prerequisites, .PHONY names, clean rules and help texts that now refer to something that is gone.",
  "2. Is any test weaker than before, apart from the removed Rust run? A failed or wrong langc or Python output must still be refused. A counter such as '5 of 5' must be computed from real comparisons and compared with the right total. A missing output file, an empty result folder or a missing row must not pass. Compare with the text at HEAD.",
  "3. Does the hash check cover EVERY Rust and Cargo file of the baseline (count the files in the folder and the rows), and does it run where the docs say it runs?",
  "4. Is each changed or new sentence in the docs true? Check numbers, file names, target names, the date of the last comparison with its source, and what is and is not compared. Look for sentences that were NOT changed and are false now (search for: rust, cargo, rustc, '10 of 10', compil, 'both', 'three languages').",
  "5. Do pins in test/review.sh, test/gate.sh and similar files agree with the new text?",
  "6. Citations FILE:LINE of changed files: does each one still point to the right line?",
  "7. Edits outside this change. Em dashes in new text. Do not report other matters of taste.",
  "Report only what you checked in the files. For each finding give the exact file and line, what is wrong, the evidence (quote it), and the smallest fix. Rank them, worst first. An empty list is a good answer when nothing is wrong. If you could not finish a repo, mark it incomplete and say what is missing.",
].join("\n");
const verifyPrompt = (slots) => [
  "Try to refute each finding below. A reviewer reported them about uncommitted edits. Read the files yourself; do not trust the quoted evidence. A finding is 'confirmed' only when you saw the defect in the current files and it is caused by this change or made false by it. Say 'refuted' when the text or code is right, when the point is one of the fixed decisions, or when it was the same before the change and still correct. Say 'unsure' when the files do not decide it. Return one verdict for each id.",
  "",
  "" + slots.change,
  "",
  "FINDINGS:",
  "" + slots.findings,
  "",
  "" + slots.tools,
].join("\n");
const wfInput = wfArgs(argsSchema, args);
phase("Review");
const groups = [
  { key: "cairn-lien-relay", text: group1Prompt },
  { key: "permit-accrue-ratify", text: group2Prompt },
  { key: "pontoon-gavel-tranche", text: group3Prompt },
  { key: "quotient-signet-barter-warrant", text: group4Prompt },
];
const reviews = await parallel(wfCapped("reviews", 4, groups).map((g) => async () => {
  const review = await wfAsk("review:" + g.key, async () => agent(reviewPrompt({
    change: changePrompt,
    tools: toolsPrompt,
    group: g.text ?? null,
    checks: checksPrompt,
  }), {
    label: "review:" + g.key,
    phase: "Review",
    agentType: "wf-reviewer",
    model: "opus",
    effort: "xhigh",
    schema: reviewSchema,
  }));
  return review ?? null;
}));
const dead = groups.map((g, i) => {
  const r = (reviews.at(i) ?? null);
  return (r != null ? null : g.key) ?? null;
}).filter((x) => x != null);
if (dead.length > 0) {
  log("No result from: " + dead.join(", "));
}
const good = reviews.filter((x) => x != null);
const rank = { broken: 0, "weaker-test": 1, "false-text": 2, minor: 3 };
const all = good.flatMap((r) => r.findings).toSorted(wfByKey((x) => wfLook(rank, x.severity))).map((f, id) => ({ id: id ?? null, ...f, id: id ?? null }));
const picked = all.slice(0, 7);
const rest = all.slice(7);
if (rest.length > 0) {
  log("" + rest.length + " findings are over the limit of 7 and were not verified; they are returned as they are");
}
phase("Verify");
const checked = await parallel(wfCapped("checked", 3, wfShards(Math.min(3, Math.ceil(picked.length / 3)), picked)).map((b, i) => async () => {
  const verdict = await wfAsk("verify:" + (i + 1), async () => agent(verifyPrompt({
    change: changePrompt,
    tools: toolsPrompt,
    findings: JSON.stringify(b ?? null, null, 1),
  }), {
    label: "verify:" + (i + 1),
    phase: "Verify",
    agentType: "wf-verifier",
    model: "opus",
    effort: "xhigh",
    schema: verdictSchema,
  }));
  return verdict ?? null;
}));
const verdicts = checked.filter((x) => x != null).flatMap((c) => c.verdicts);
return {
  dead: dead ?? null,
  repos: good.flatMap((r) => r.repos),
  verified: picked.map((f) => ({
    ...f,
    check: ((verdicts.find((x) => x.id === f.id) ?? null) ?? "no verdict") ?? null,
  })),
  not_verified: rest ?? null,
};
// Generated from /Users/oobi/Documents/errand-workflow/examples/review-no-rust/flow.lang. Change that file, not this one. Checksum ebee4e8a9136e178903d3a597f8a55142285f856a5a6a88b2106f50fab41692e.
