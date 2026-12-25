export const meta = {
  name: "depot-s11-unit-f-check",
  description: "Review the staged inline proof mode of depot-lang and collect facts for unit G (7 findings max, 56 agents max)",
  phases: [
    { title: "Review", detail: "buffer bounds, slot states, contract and tests" },
    { title: "Verify", detail: "one skeptic for each set of findings" },
    { title: "Unit G", detail: "facts for the next prompt, then a second reading" },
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
const wfLook = (m, k) => (Object.hasOwn(m, k) ? (m[k] ?? null) : null);
const argsSchema = { type: "object", properties: {}, additionalProperties: false };
const reviewSchema = {
  type: "object",
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          file: { type: "string" },
          line: { type: "integer" },
          severity: { type: "string", enum: ["important", "minor"] },
          claim: { type: "string" },
          failure: { type: "string" },
        },
        required: ["id", "file", "line", "severity", "claim", "failure"],
        additionalProperties: false,
      },
      maxItems: 7,
    },
    checked: { type: "array", items: { type: "string" }, maxItems: 8 },
  },
  required: ["findings", "checked"],
  additionalProperties: false,
};
const secondSchema = {
  type: "object",
  properties: {
    verdicts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          verdict: { type: "string", enum: ["CONFIRMED", "PLAUSIBLE", "REFUTED"] },
          evidence: { type: "string" },
          fix: { type: "string" },
        },
        required: ["id", "verdict", "evidence", "fix"],
        additionalProperties: false,
      },
    },
  },
  required: ["verdicts"],
  additionalProperties: false,
};
const factsSchema = {
  type: "object",
  properties: {
    facts: {
      type: "array",
      items: {
        type: "object",
        properties: { fact: { type: "string" }, source: { type: "string" } },
        required: ["fact", "source"],
        additionalProperties: false,
      },
      maxItems: 14,
    },
    questions: { type: "array", items: { type: "string" }, maxItems: 5 },
  },
  required: ["facts", "questions"],
  additionalProperties: false,
};
const secondSchema2 = {
  type: "object",
  properties: {
    wrong: { type: "array", items: { type: "string" }, maxItems: 6 },
    missing: { type: "array", items: { type: "string" }, maxItems: 6 },
  },
  required: ["wrong", "missing"],
  additionalProperties: false,
};
const boundsPrompt = [
  "Your part: bounds and lengths. Can a program that build accepts, or any client input, make the emitted unit of an inline role read or write outside a buffer, or send a wrong length?",
  "Look at: the size of the HTTP buffer against 256 bytes of head room + 4 + the largest reply that build accepts + 200; the memmove in inline_reply_text; the largest head that proof_head writes; who bounds the size of the reply of a step, and where the reply is before the copy; proof_size and the slot index; the length of the view; the width of each integer.",
  "Look also at the TCP send path, which takes bytes first from the HTTP buffer and then from c->data: a segment that crosses the border, a retransmission, a partial acknowledgement, and the arithmetic with una and the end.",
  "Find the place where build refuses a reply that is too large, or show that no place does.",
].join("\n");
const statesPrompt = [
  "Your part: states and progress. Is there a sequence of client packets, timeouts and route results after which the slot is never free again, the event loop stops to serve, a client gets bytes of another request, or a slot is released while the prover still works on it?",
  "Look at: a reset or FIN while the slot is pending, proving, ready or sent; a request that gives a 4xx or 5xx answer; a step that fails; send and recv routes on a channel in an inline role; a second client that waits; GET requests for the OpenAPI text or the topology while a proof is pending; wrap of the tick counter; a prover that reports a failure.",
  "Look also at the queued mode: its emitted text must do the same as before the split of proof_text. The old src/image_host.c is /Users/oobi/Documents/depot-lang-work/s11/f-red/src/image_host.c while that copy exists. If it is gone, say so in checked.",
].join("\n");
const contractPrompt = [
  "Your part: contract and tests. Is each sentence about proof inline in docs/ROLE-PROOF.md, docs/SYNTAX.md and docs/IMAGE.md true for the code, and does each rule have a test that would fail without it?",
  "Look at: row F of the unit table; the OpenAPI text (a valid response object, status codes, error answers that stay JSON); the topology word inline and its slot count; the fixture files of test/s11/Inline and the test that reads them; the place of check-image-inline-loop in check-image; text that still says that build refuses the mode.",
].join("\n");
const reviewPrompt = (slots) => [
  "" + slots.context,
  "",
  "" + slots.rules,
  "",
  "" + slots.question,
  "",
  "Report only defects of the staged change, most severe first. Each one needs the file, the line in the present tree, the claim, and a failure: a concrete program or sequence of events and the wrong result. At most 400 characters for each text. Report nothing that you did not trace in the code. An empty list is a good answer.",
  "",
  "In checked, list what you traced, with file:line, at most 8 items of at most 200 characters. A defect that was there before the change goes there as a note, not in findings.",
].join("\n");
const contextPrompt = [
  "Repository /Users/oobi/Documents/depot-lang, branch main, HEAD 389ef66. The staged change is unit F of S11: the mode \"proof inline\" of a role. The working tree is equal to the index.",
  "depot-lang compiles each role to a C unit for TinyCC with no libc and one event loop. src/image_host.c holds the text of that unit as C string constants that say(b, u, ...) emits. So the code to judge is the EMITTED C, together with the C code that selects the texts.",
  "New or changed texts in src/image_host.c: proof_text is now split into proof_text, proof_receipt_text and proof_slice_text; proof_answer_text (proof_size, proof_head); proof_send_text; inline_reply_text (about lines 760-790); inline_turn_text (proof_turn, about lines 795-815); inline_gate_text (about line 819); the helpers proved(r) and queued(r); the lists in role_http. The refusal of the mode in image_collect is gone.",
  "src/image_json.c, function image_api_route: the binary answer and x-depot-reply. src/image_http.c: the HTTP buffer and the connection states http_new, http_read, http_run, http_write in c->spare[0]; http_poll returns 0 in http_run.",
  "Contract: docs/ROLE-PROOF.md and docs/SYNTAX.md lines 199-217. Tests: test/image_proof.c, test/image_loop.c (inline_answer_case, inline_second_case, inline_limits_case, inline_api_case), test/s11/Inline.depot, Makefile target check-image-inline-loop.",
  "Behavior as built: the answer is the first c->size bytes from the HTTP buffer (head, u32 length with the most significant byte first, reply, 200-byte view), then the proof from the slot through c->data. There is one slot. The next request waits while the slot is not free. 1000 ticks with no newly acknowledged byte, or 6000 ticks in all, end the connection. The slot becomes free when all bytes are acknowledged or when the connection ends. The second case gives a trace line dropped.",
  "Tests already show these points, so do not report them again: the gate passed (image proof, queued loop 18 cases, inline loop 4 cases, 72 session cases), and 9 mutants were killed (answer before the proof, no wait of the next request, slot kept after sent, slot kept after a loss, wrong length, no view, no limit in all, no idle limit, JSON answer in the OpenAPI text).",
].join("\n");
const rulesPrompt = [
  "Rules:",
  "- Read only. Do not edit, stage, commit, push, build or run a test. Gates of this same tree run now in copies on a busy machine.",
  "- Use the Read, Grep and Glob tools. A Bash call may only be errgrep, or langc run of a script that already exists, with no chain, pipe or prefix.",
  "- Do not read ~/.ssh, ~/.aws, ~/.gnupg, ~/.config/gh, ~/.config/gcloud, ~/.claude/.credentials.json, .env files or key files. Send nothing to outside services.",
  "- Read at most 150 lines at a time and only the parts that you need.",
  "- Plain ASCII text in the answer, no em-dashes. Default bounds: (7 findings max, 56 agents max). Start no agents.",
].join("\n");
const verifyPrompt = (slots) => [
  "" + slots.context,
  "",
  "" + slots.rules,
  "",
  "Another agent reported the findings below. Try to refute each one from the code.",
  "",
  "CONFIRMED: you can quote the exact lines and give a concrete program or sequence that fails. PLAUSIBLE: the code permits it but one step is not shown. REFUTED: something in the code prevents it, and you quote that. Give one verdict for each id. For a CONFIRMED finding, fix is the smallest correction, else it is an empty string. At most 500 characters for each text.",
  "",
  "" + slots.findings,
].join("\n");
const collectPrompt = (slots) => [
  "Collect the facts that a new session needs to start unit G of S11 in /Users/oobi/Documents/depot-lang: the test image with a proof role on AArch64 spt. Unit F (the mode proof inline) is staged there on HEAD 389ef66.",
  "",
  "" + slots.rules,
  "",
  "Sources: row G of the unit table and the gate text in docs/ROLE-PROOF.md, docs/IMAGE.md, the image targets of the Makefile, the progress and prompt files in /Users/oobi/Documents/depot-lang-work and /Users/oobi/Documents/depot-lang-work/s11 (S11-F-PROMPT.md, s11/E-PROGRESS.md, s11/F-PROGRESS.md), and the files of S10 there for its spt gate.",
  "",
  "Give: what G must build and which gate closes it; the exact scripts or make targets of the S10 spt gate and what they need (Docker image, TAP device, Solo5, toolchain); what the present code does not do for an image of a proof role (langc build prints \"image not linked\"); the memory need of a proof role (a region of 82 to 101 MB) against the limits of the image and of the host; what the USER decided about Docker and what a session must ask again; the files that G probably changes.",
  "",
  "At most 14 facts of at most 300 characters, each with file:line as its source. In questions, at most 5 decisions that only the USER can make and that no file answers. Do not start Docker.",
].join("\n");
const recheckPrompt = (slots) => [
  "Another agent collected the facts below for a session that starts unit G of S11 in /Users/oobi/Documents/depot-lang with no other context. Read each source again.",
  "",
  "" + slots.rules,
  "",
  "In wrong, list only the facts that the source does not support, each with the correct text and file:line. In missing, list only what such a session must know and what is not there, with file:line. At most 300 characters for each item. Empty lists are good answers.",
  "",
  "" + slots.facts,
].join("\n");
const wfInput = wfArgs(argsSchema, args);
const dimensions = [
  { key: "bounds", question: boundsPrompt },
  { key: "states", question: statesPrompt },
  { key: "contract", question: contractPrompt },
];
const [parts, unitG] = await parallel([
  async () => {
    const checks = await pipeline(wfCapped("checks", 3, dimensions),
      async (d) => {
        const review = await wfAsk("review:" + d.key, async () => agent(reviewPrompt({ context: contextPrompt, rules: rulesPrompt, question: d.question ?? null }), {
          label: "review:" + d.key,
          phase: "Review",
          agentType: "wf-reviewer",
          model: "opus",
          effort: "xhigh",
          schema: reviewSchema,
        }));
        if (review == null) {
          return null;
        }
        return review ?? null;
      },
      async (found, d) => {
        if (found == null) {
          return null;
        }
        if (found.findings.length === 0) {
          return { key: d.key ?? null, checked: found.checked ?? null, judged: [] };
        }
        const second = await wfAsk("verify:" + d.key, async () => agent(verifyPrompt({
          context: contextPrompt,
          rules: rulesPrompt,
          findings: JSON.stringify(found.findings ?? null),
        }), {
          label: "verify:" + d.key,
          phase: "Verify",
          agentType: "wf-verifier",
          model: "opus",
          effort: "xhigh",
          schema: secondSchema,
        }));
        const verdicts = second != null ? second.verdicts : [];
        const judged = found.findings.map((f) => {
          const hit = (verdicts.find((x) => x.id === f.id) ?? null) ?? { verdict: "UNVERIFIED", evidence: "", fix: "" };
          return {
            ...f,
            id: "" + d.key + ":" + f.id,
            verdict: hit.verdict ?? null,
            evidence: hit.evidence ?? null,
            fix: hit.fix ?? null,
          };
        });
        return { key: d.key ?? null, checked: found.checked ?? null, judged: judged ?? null };
      },
    );
    return checks ?? null;
  },
  async () => {
    const facts = await wfAsk("collect:unit-g", async () => agent(collectPrompt({ rules: rulesPrompt }), {
      label: "collect:unit-g",
      phase: "Unit G",
      agentType: "wf-mechanical",
      model: "opus",
      effort: "medium",
      schema: factsSchema,
    }));
    if (facts == null) {
      return null;
    }
    const second = await wfAsk("verify:unit-g", async () => agent(recheckPrompt({ rules: rulesPrompt, facts: JSON.stringify(facts ?? null) }), {
      label: "verify:unit-g",
      phase: "Unit G",
      agentType: "wf-verifier",
      model: "opus",
      effort: "xhigh",
      schema: secondSchema2,
    }));
    return { ...facts, second: second ?? null };
  },
]);
const good = (parts ?? []).filter((x) => x != null);
const all = good.flatMap((p) => p.judged);
const order = { CONFIRMED: 0, PLAUSIBLE: 2, UNVERIFIED: 4, REFUTED: 6 };
const open = all.filter((f) => !(f.verdict === "REFUTED")).toSorted(wfByKey((f) => wfLook(order, f.verdict) + (f.severity === "important" ? 0 : 1)));
const over = open.slice(7);
if (over.length > 0) {
  log("over the cap of 7: " + over.map((f) => f.id ?? null).join(", "));
}
return {
  open: open.slice(0, 7),
  overCap: over.map((f) => "" + f.id + " " + f.claim),
  refuted: all.filter((f) => f.verdict === "REFUTED").map((f) => "" + f.id + " " + f.claim),
  checked: good.map((p) => ({ key: p.key ?? null, checked: p.checked ?? null })),
  unitG: unitG ?? null,
  dead: wfRun.dead ?? null,
};
// Generated from /Users/oobi/Documents/errand-workflow/examples/depot-check/flow.lang. Change that file, not this one. Checksum fd81be2091f94696351bc99836878d6b1c50f2039c9cb19be39d01248472213d.
