export const meta = {
  name: 'review-no-rust-token-targets',
  description: 'Review the uncommitted diffs that stop token targets from compiling Rust in 13 repos, then try to refute each finding',
  phases: [
    { title: 'Review', detail: 'four read-only reviewers, three or four repos each' },
    { title: 'Verify', detail: 'at most three verifiers over at most seven findings' },
  ],
}

const S = '/private/tmp/claude-501/s/646254277951/scratchpad'
const RUN = `/Users/oobi/Documents/errand-lang/build/langc run ${S}/nrmain.lang`

const TOOLS = `HOW TO READ. Use the Read tool for files (offset and limit for a file over 150 lines). Each Bash call must be exactly one command of this form, with no pipe, no ';', no '&&', no '||', no environment prefix and no '$( )':
  ${RUN} VERB ARGS
Verbs:
  diff REPO            git status, changed Rust or Cargo files (want none), token block against HEAD, then git diff HEAD -U1. It shows only the LAST 420 lines, so use 'part' for files that are cut.
  part REPO FILE...    the diff of only these files (last 260 lines of each)
  old REPO PATH        the text of PATH at HEAD (last 400 lines)
  log REPO PATH        the last 20 commits that changed PATH, with dates
  search REPO PATTERN GLOB LIMIT    case-insensitive regex search in REPO. Quote PATTERN and GLOB. GLOB "*" means all files.
  cites REPO           citations FILE:LINE of the changed files, and the line ranges that changed (slow)
REPO is a bare folder name such as lien-lang; the folder is /Users/oobi/Documents/REPO. A call that moves to the background sends a notice when it ends; do not start a second copy.
You are READ-ONLY. Change no file, run no make target, run no git command that writes, make no network call, start no agent. Direct grep, rg, awk, sed, cat and git commands are refused by hooks: do not look for a way around a refusal. Another workflow is editing errand-lang and rampart-lang now: do not review those two.
Limits: (7 findings max, 56 agents max).`

const CHANGE = `THE CHANGE. The user asked that the token-count targets of these repos stop compiling Rust. Each repo compares the size of a program in its own language with the same program in Rust and in Python. Before, the token target compiled and ran the Rust programs to show that their outputs were the same. Now it must not start cargo or rustc.
DECISIONS THAT ARE FIXED (not findings):
- The Rust and Cargo files stay byte for byte as they were. They are still counted as text. A hash check covers them.
- The docs say when the Rust outputs were last compared, and do not claim that they are compared now.
- Python and langc programs still run and their outputs are still compared.
- Dated history (records of past runs, old mutant lists, closed milestone rows) is not rewritten.
- In signet-lang, warrant-lang and barter-lang the hash check runs only with the token comparison, not in 'make check'.
- quotient-lang: halo2-check, plonky3-check and CARGO_TEST are outside the task and stay.
- warrant-lang: two outdated text lines stay (the comment at Makefile:471-475 and one sentence at docs/TRUST.md:49), because the release lock kernel/LOCK.sha256 covers those files.
- The edits are uncommitted in the main checkouts, on purpose.`

const CHECKS = `WHAT TO CHECK in each repo, with evidence from the files themselves:
1. Does any token target, 'make check' or CI file still start cargo, cargocho, rustc or a compiled Rust binary? Follow variables and scripts, also a C helper that starts processes. Look for variables, prerequisites, .PHONY names, clean rules and help texts that now refer to something that is gone.
2. Is any test weaker than before, apart from the removed Rust run? A failed or wrong langc or Python output must still be refused. A counter such as '5 of 5' must be computed from real comparisons and compared with the right total. A missing output file, an empty result folder or a missing row must not pass. Compare with the text at HEAD.
3. Does the hash check cover EVERY Rust and Cargo file of the baseline (count the files in the folder and the rows), and does it run where the docs say it runs?
4. Is each changed or new sentence in the docs true? Check numbers, file names, target names, the date of the last comparison with its source, and what is and is not compared. Look for sentences that were NOT changed and are false now (search for: rust, cargo, rustc, '10 of 10', compil, 'both', 'three languages').
5. Do pins in test/review.sh, test/gate.sh and similar files agree with the new text?
6. Citations FILE:LINE of changed files: does each one still point to the right line?
7. Edits outside this change. Em dashes in new text. Do not report other matters of taste.
Report only what you checked in the files. For each finding give the exact file and line, what is wrong, the evidence (quote it), and the smallest fix. Rank them, worst first. An empty list is a good answer when nothing is wrong. If you could not finish a repo, mark it incomplete and say what is missing.`

const GROUPS = [
  { key: 'cairn-lien-relay', text: `REPOS:
- cairn-lang (HEAD a56e602). Files: Makefile SPEC.md docs/PLAN.md docs/TOKEN-BASELINE.md docs/VALIDATION.md test/review.sh. Date of the last comparison 2026-11-01, from SPEC.md:49, commit 0175ef1. Untracked .kanon-* files are not part of the change.
- lien-lang. Files: Makefile docs/TOKEN-BASELINE.md docs/VALIDATION.md test/review.sh. Date 2026-11-12, from /Users/oobi/Documents/lien-lang-work/s11/RECORD.md:669. This date is uncertain: check in /Users/oobi/Documents/lien-lang-work and in the repo whether a LATER Rust run is recorded (for example at the S16 close of 2026-11-20). Check also the new wording of docs/VALIDATION.md V21, which credits a 10-of-10 run to cairn-lang S15.
- relay-lang (HEAD 68a9bec). Files: AGENTS.md Makefile docs/PLAN.md docs/TOKEN-BASELINE.md docs/VALIDATION.md test/review.sh. Date 2026-11-03.` },
  { key: 'permit-accrue-ratify', text: `REPOS:
- permit-lang (HEAD 279f3c2). Files: Makefile docs/PLAN.md docs/TOKEN-BASELINE.md docs/VALIDATION.md test/review.sh. Date 2026-11-05.
- accrue-lang (HEAD 1674bcc). Files: Makefile docs/TOKEN-BASELINE.md. Date 2026-11-05.
- ratify-lang. Files: Makefile README.md AGENTS.md docs/TOKEN-BASELINE.md test/review.sh. Date 2026-11-11, INFERRED from commit 22caa70 (no run log was found): check whether the repo or /Users/oobi/Documents/ratify-lang-work supports or contradicts it, and whether the docs state it more firmly than the evidence allows.` },
  { key: 'pontoon-gavel-tranche', text: `REPOS:
- pontoon-lang. Files: AGENTS.md Makefile README.md docs/MILESTONES.md docs/TOKEN-BASELINE.md test/review.sh test/tokcount.c. Date 2026-12-09. Untracked .kanon-replies/ is not part of the change.
- gavel-lang (HEAD 18bd6e0). Files: Makefile README.md SPEC.md docs/PLAN.md docs/TOKEN-BASELINE.md docs/VALIDATION.md test/tokcount.c. Date 2026-12-11, from /Users/oobi/Documents/gavel-lang-work/s22/u6-baseline.out. docs/PLAN.md row A6 still says 10 of 10 as history.
- tranche-lang. Files: AGENTS.md Makefile docs/TOKEN-BASELINE.md docs/VALIDATION.md docs/host/README.md test/gate.sh test/tokcount.c, changed test/tokens/{good,changed-bytes,langc-fail,python-fail}/g2-transfer.rc, and 8 deleted fixtures (g2-transfer.rs.out in those four folders, and all of test/tokens/rust-fail). Date 2026-11-26. Its tests have not finished yet, so read test/tokcount.c and the four fixtures with special care: which rows does the C code need, what happens with a missing Python output, an old 'rust 0' row, an empty folder, a duplicate row? Does removal of the rust-fail case remove the only test of some refusal that is still in the code?` },
  { key: 'quotient-signet-barter-warrant', text: `REPOS:
- quotient-lang. Files: AGENTS.md Makefile README.md docs/PLAN.md docs/TOKEN-BASELINE.md test/review.sh. Date 2026-12-12. 'make baseline' and 'make tokens' must not start Rust; halo2-check and plonky3-check may.
- signet-lang. Files: Makefile docs/TOKENS.md docs/VALIDATION.md. Date 2026-12-17.
- warrant-lang. Files: study/client.c study/README.md study/inputs.sha256. Date 2026-12-17. Check that study/inputs.sha256 has the right hash rows for the new files as far as you can tell by reading, that the C program still refuses a failed or wrong Python result, and that no other file that the lock covers was changed.
- barter-lang: the main checkout is NOT changed, because docs/PLAN.md and docs/STATUS.md hold the unfinished edits of someone else. The change is the patch ${S}/barter-no-rust.patch (docs/STATUS.md, docs/TOKEN-BASELINE.md, test/tokens/check.c). A copy with the patch applied is ${S}/nrcopies/barter-lang-patch. Date 2026-12-20 UTC. Review the patch text and the patched copy.` },
]

const FINDINGS = {
  type: 'object',
  required: ['repos', 'findings'],
  properties: {
    repos: { type: 'array', items: { type: 'object', required: ['repo', 'state', 'rust_still_started_by', 'rust_files', 'hash_rows', 'hash_check_runs_in', 'note'], properties: {
      repo: { type: 'string' },
      state: { type: 'string', enum: ['ok', 'findings', 'incomplete'] },
      rust_still_started_by: { type: 'string', description: 'targets or files that still start Rust, or none' },
      rust_files: { type: 'integer' },
      hash_rows: { type: 'integer' },
      hash_check_runs_in: { type: 'string' },
      note: { type: 'string' },
    } } },
    findings: { type: 'array', maxItems: 7, items: { type: 'object', required: ['repo', 'file', 'line', 'severity', 'claim', 'evidence', 'fix'], properties: {
      repo: { type: 'string' },
      file: { type: 'string' },
      line: { type: 'integer' },
      severity: { type: 'string', enum: ['broken', 'weaker-test', 'false-text', 'minor'] },
      claim: { type: 'string' },
      evidence: { type: 'string' },
      fix: { type: 'string' },
    } } },
  },
}

const VERDICTS = {
  type: 'object',
  required: ['verdicts'],
  properties: { verdicts: { type: 'array', items: { type: 'object', required: ['id', 'verdict', 'reason', 'fix'], properties: {
    id: { type: 'integer' },
    verdict: { type: 'string', enum: ['confirmed', 'refuted', 'unsure'] },
    reason: { type: 'string' },
    fix: { type: 'string', description: 'the smallest correct fix, or none' },
  } } } },
}

phase('Review')
const reviews = await parallel(GROUPS.map(g => () =>
  agent(`You review uncommitted edits in several small language repos. You did not write them.\n\n${CHANGE}\n\n${g.text}\n\n${CHECKS}\n\n${TOOLS}`,
    { effort: 'xhigh', model: 'opus', label: `review:${g.key}`, phase: 'Review', agentType: 'wf-reviewer', schema: FINDINGS })))

const dead = GROUPS.filter((_, i) => !reviews[i]).map(g => g.key)
if (dead.length) log(`No result from: ${dead.join(', ')}`)

const RANK = { broken: 0, 'weaker-test': 1, 'false-text': 2, minor: 3 }
const all = reviews.filter(Boolean).flatMap(r => r.findings)
  .sort((a, b) => RANK[a.severity] - RANK[b.severity])
  .map((f, id) => ({ id, ...f }))
const picked = all.slice(0, 7)
const rest = all.slice(7)
if (rest.length) log(`${rest.length} findings are over the limit of 7 and were not verified; they are returned as they are`)

phase('Verify')
const lanes = Math.min(3, Math.ceil(picked.length / 3))
const batches = Array.from({ length: lanes }, (_, i) => picked.filter((_, j) => j % lanes === i))
const checked = await parallel(batches.map((b, i) => () =>
  agent(`Try to refute each finding below. A reviewer reported them about uncommitted edits. Read the files yourself; do not trust the quoted evidence. A finding is 'confirmed' only when you saw the defect in the current files and it is caused by this change or made false by it. Say 'refuted' when the text or code is right, when the point is one of the fixed decisions, or when it was the same before the change and still correct. Say 'unsure' when the files do not decide it. Return one verdict for each id.\n\n${CHANGE}\n\nFINDINGS:\n${JSON.stringify(b, null, 1)}\n\n${TOOLS}`,
    { effort: 'xhigh', model: 'opus', label: `verify:${i + 1}`, phase: 'Verify', agentType: 'wf-verifier', schema: VERDICTS })))

const verdicts = checked.filter(Boolean).flatMap(v => v.verdicts)
return {
  dead,
  repos: reviews.filter(Boolean).flatMap(r => r.repos),
  verified: picked.map(f => ({ ...f, check: verdicts.find(v => v.id === f.id) || 'no verdict' })),
  not_verified: rest,
}