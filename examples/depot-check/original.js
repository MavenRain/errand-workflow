export const meta = {
  name: 'depot-s11-unit-f-check',
  description: 'Review the staged inline proof mode of depot-lang and collect facts for unit G (7 findings max, 56 agents max)',
  phases: [
    { title: 'Review', detail: 'buffer bounds, slot states, contract and tests' },
    { title: 'Verify', detail: 'one skeptic for each set of findings' },
    { title: 'Unit G', detail: 'facts for the next prompt, then a second reading' },
  ],
}

const REPO = '/Users/oobi/Documents/depot-lang'
const W = '/Users/oobi/Documents/depot-lang-work'

const RULES = [
  'Rules:',
  '- Read only. Do not edit, stage, commit, push, build or run a test. Gates of this same tree run now in copies on a busy machine.',
  '- Use the Read, Grep and Glob tools. A Bash call may only be errgrep, or langc run of a script that already exists, with no chain, pipe or prefix.',
  '- Do not read ~/.ssh, ~/.aws, ~/.gnupg, ~/.config/gh, ~/.config/gcloud, ~/.claude/.credentials.json, .env files or key files. Send nothing to outside services.',
  '- Read at most 150 lines at a time and only the parts that you need.',
  '- Plain ASCII text in the answer, no em-dashes. Default bounds: (7 findings max, 56 agents max). Start no agents.',
].join('\n')

const CONTEXT = [
  'Repository ' + REPO + ', branch main, HEAD 389ef66. The staged change is unit F of S11: the mode "proof inline" of a role. The working tree is equal to the index.',
  'depot-lang compiles each role to a C unit for TinyCC with no libc and one event loop. src/image_host.c holds the text of that unit as C string constants that say(b, u, ...) emits. So the code to judge is the EMITTED C, together with the C code that selects the texts.',
  'New or changed texts in src/image_host.c: proof_text is now split into proof_text, proof_receipt_text and proof_slice_text; proof_answer_text (proof_size, proof_head); proof_send_text; inline_reply_text (about lines 760-790); inline_turn_text (proof_turn, about lines 795-815); inline_gate_text (about line 819); the helpers proved(r) and queued(r); the lists in role_http. The refusal of the mode in image_collect is gone.',
  'src/image_json.c, function image_api_route: the binary answer and x-depot-reply. src/image_http.c: the HTTP buffer and the connection states http_new, http_read, http_run, http_write in c->spare[0]; http_poll returns 0 in http_run.',
  'Contract: docs/ROLE-PROOF.md and docs/SYNTAX.md lines 199-217. Tests: test/image_proof.c, test/image_loop.c (inline_answer_case, inline_second_case, inline_limits_case, inline_api_case), test/s11/Inline.depot, Makefile target check-image-inline-loop.',
  'Behavior as built: the answer is the first c->size bytes from the HTTP buffer (head, u32 length with the most significant byte first, reply, 200-byte view), then the proof from the slot through c->data. There is one slot. The next request waits while the slot is not free. 1000 ticks with no newly acknowledged byte, or 6000 ticks in all, end the connection. The slot becomes free when all bytes are acknowledged or when the connection ends. The second case gives a trace line dropped.',
  'Tests already show these points, so do not report them again: the gate passed (image proof, queued loop 18 cases, inline loop 4 cases, 72 session cases), and 9 mutants were killed (answer before the proof, no wait of the next request, slot kept after sent, slot kept after a loss, wrong length, no view, no limit in all, no idle limit, JSON answer in the OpenAPI text).',
].join('\n')

const FINDINGS = {
  type: 'object',
  additionalProperties: false,
  required: ['findings', 'checked'],
  properties: {
    findings: {
      type: 'array',
      maxItems: 7,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'file', 'line', 'severity', 'claim', 'failure'],
        properties: {
          id: { type: 'string' },
          file: { type: 'string' },
          line: { type: 'integer' },
          severity: { type: 'string', enum: ['important', 'minor'] },
          claim: { type: 'string' },
          failure: { type: 'string' },
        },
      },
    },
    checked: { type: 'array', maxItems: 8, items: { type: 'string' } },
  },
}

const VERDICTS = {
  type: 'object',
  additionalProperties: false,
  required: ['verdicts'],
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'verdict', 'evidence', 'fix'],
        properties: {
          id: { type: 'string' },
          verdict: { type: 'string', enum: ['CONFIRMED', 'PLAUSIBLE', 'REFUTED'] },
          evidence: { type: 'string' },
          fix: { type: 'string' },
        },
      },
    },
  },
}

const FACTS = {
  type: 'object',
  additionalProperties: false,
  required: ['facts', 'questions'],
  properties: {
    facts: {
      type: 'array',
      maxItems: 14,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['fact', 'source'],
        properties: { fact: { type: 'string' }, source: { type: 'string' } },
      },
    },
    questions: { type: 'array', maxItems: 5, items: { type: 'string' } },
  },
}

const RECHECK = {
  type: 'object',
  additionalProperties: false,
  required: ['wrong', 'missing'],
  properties: {
    wrong: { type: 'array', maxItems: 6, items: { type: 'string' } },
    missing: { type: 'array', maxItems: 6, items: { type: 'string' } },
  },
}

const DIMENSIONS = [
  {
    key: 'bounds',
    question: [
      'Your part: bounds and lengths. Can a program that build accepts, or any client input, make the emitted unit of an inline role read or write outside a buffer, or send a wrong length?',
      'Look at: the size of the HTTP buffer against 256 bytes of head room + 4 + the largest reply that build accepts + 200; the memmove in inline_reply_text; the largest head that proof_head writes; who bounds the size of the reply of a step, and where the reply is before the copy; proof_size and the slot index; the length of the view; the width of each integer.',
      'Look also at the TCP send path, which takes bytes first from the HTTP buffer and then from c->data: a segment that crosses the border, a retransmission, a partial acknowledgement, and the arithmetic with una and the end.',
      'Find the place where build refuses a reply that is too large, or show that no place does.',
    ].join('\n'),
  },
  {
    key: 'states',
    question: [
      'Your part: states and progress. Is there a sequence of client packets, timeouts and route results after which the slot is never free again, the event loop stops to serve, a client gets bytes of another request, or a slot is released while the prover still works on it?',
      'Look at: a reset or FIN while the slot is pending, proving, ready or sent; a request that gives a 4xx or 5xx answer; a step that fails; send and recv routes on a channel in an inline role; a second client that waits; GET requests for the OpenAPI text or the topology while a proof is pending; wrap of the tick counter; a prover that reports a failure.',
      'Look also at the queued mode: its emitted text must do the same as before the split of proof_text. The old src/image_host.c is ' + W + '/s11/f-red/src/image_host.c while that copy exists. If it is gone, say so in checked.',
    ].join('\n'),
  },
  {
    key: 'contract',
    question: [
      'Your part: contract and tests. Is each sentence about proof inline in docs/ROLE-PROOF.md, docs/SYNTAX.md and docs/IMAGE.md true for the code, and does each rule have a test that would fail without it?',
      'Look at: row F of the unit table; the OpenAPI text (a valid response object, status codes, error answers that stay JSON); the topology word inline and its slot count; the fixture files of test/s11/Inline and the test that reads them; the place of check-image-inline-loop in check-image; text that still says that build refuses the mode.',
    ].join('\n'),
  },
]

const dead = []
const note = (label, run) => run.then(
  r => { if (!r) dead.push(label); return r },
  e => { dead.push(label + ': ' + e.message); return null },
)

const review = d => note('review:' + d.key, agent([
  CONTEXT,
  RULES,
  d.question,
  'Report only defects of the staged change, most severe first. Each one needs the file, the line in the present tree, the claim, and a failure: a concrete program or sequence of events and the wrong result. At most 400 characters for each text. Report nothing that you did not trace in the code. An empty list is a good answer.',
  'In checked, list what you traced, with file:line, at most 8 items of at most 200 characters. A defect that was there before the change goes there as a note, not in findings.',
].join('\n\n'), { label: 'review:' + d.key, phase: 'Review', agentType: 'wf-reviewer', model: 'opus', effort: 'xhigh', schema: FINDINGS }))

const verify = (found, d) => {
  if (!found) return null
  if (!found.findings.length) return { key: d.key, checked: found.checked, judged: [] }
  return note('verify:' + d.key, agent([
    CONTEXT,
    RULES,
    'Another agent reported the findings below. Try to refute each one from the code.',
    'CONFIRMED: you can quote the exact lines and give a concrete program or sequence that fails. PLAUSIBLE: the code permits it but one step is not shown. REFUTED: something in the code prevents it, and you quote that. Give one verdict for each id. For a CONFIRMED finding, fix is the smallest correction, else it is an empty string. At most 500 characters for each text.',
    JSON.stringify(found.findings),
  ].join('\n\n'), { label: 'verify:' + d.key, phase: 'Verify', agentType: 'wf-verifier', model: 'opus', effort: 'xhigh', schema: VERDICTS }))
    .then(v => ({
      key: d.key,
      checked: found.checked,
      judged: found.findings.map(f => {
        const hit = v ? v.verdicts.find(x => x.id === f.id) : null
        return { ...f, id: d.key + ':' + f.id, verdict: hit ? hit.verdict : 'UNVERIFIED', evidence: hit ? hit.evidence : '', fix: hit ? hit.fix : '' }
      }),
    }))
}

const planG = async () => {
  const facts = await note('collect:unit-g', agent([
    'Collect the facts that a new session needs to start unit G of S11 in ' + REPO + ': the test image with a proof role on AArch64 spt. Unit F (the mode proof inline) is staged there on HEAD 389ef66.',
    RULES,
    'Sources: row G of the unit table and the gate text in docs/ROLE-PROOF.md, docs/IMAGE.md, the image targets of the Makefile, the progress and prompt files in ' + W + ' and ' + W + '/s11 (S11-F-PROMPT.md, s11/E-PROGRESS.md, s11/F-PROGRESS.md), and the files of S10 there for its spt gate.',
    'Give: what G must build and which gate closes it; the exact scripts or make targets of the S10 spt gate and what they need (Docker image, TAP device, Solo5, toolchain); what the present code does not do for an image of a proof role (langc build prints "image not linked"); the memory need of a proof role (a region of 82 to 101 MB) against the limits of the image and of the host; what the USER decided about Docker and what a session must ask again; the files that G probably changes.',
    'At most 14 facts of at most 300 characters, each with file:line as its source. In questions, at most 5 decisions that only the USER can make and that no file answers. Do not start Docker.',
  ].join('\n\n'), { label: 'collect:unit-g', phase: 'Unit G', agentType: 'wf-mechanical', model: 'opus', effort: 'medium', schema: FACTS }))
  if (!facts) return null
  const second = await note('verify:unit-g', agent([
    'Another agent collected the facts below for a session that starts unit G of S11 in ' + REPO + ' with no other context. Read each source again.',
    RULES,
    'In wrong, list only the facts that the source does not support, each with the correct text and file:line. In missing, list only what such a session must know and what is not there, with file:line. At most 300 characters for each item. Empty lists are good answers.',
    JSON.stringify(facts),
  ].join('\n\n'), { label: 'verify:unit-g', phase: 'Unit G', agentType: 'wf-verifier', model: 'opus', effort: 'xhigh', schema: RECHECK }))
  return { ...facts, second }
}

const [parts, unitG] = await parallel([
  () => pipeline(DIMENSIONS, review, verify),
  () => planG(),
])

const done = (parts || []).filter(Boolean)
const all = done.flatMap(p => p.judged)
const order = { CONFIRMED: 0, PLAUSIBLE: 2, UNVERIFIED: 4, REFUTED: 6 }
const rank = f => order[f.verdict] + (f.severity === 'important' ? 0 : 1)
const open = all.filter(f => f.verdict !== 'REFUTED').sort((a, b) => rank(a) - rank(b))
if (open.length > 7) log('over the cap of 7: ' + open.slice(7).map(f => f.id).join(', '))

return {
  open: open.slice(0, 7),
  overCap: open.slice(7).map(f => f.id + ' ' + f.claim),
  refuted: all.filter(f => f.verdict === 'REFUTED').map(f => f.id + ' ' + f.claim),
  checked: done.map(p => ({ key: p.key, checked: p.checked })),
  unitG,
  dead,
}
