export const meta = {
  name: "selftest-agents",
  description: "Self-test of errand-workflow: agents on planned replies",
  phases: [{ title: "Agents" }],
};
const wfRun = { cap: 3, agents: 0, dead: [], dropped: [] };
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
const wfChild = async (name, share, schema, call) => {
  if (!wfTake("child " + name, share)) return null;
  const got = await wfSettle(call());
  const fault = got.error ?? (got.reply === null ? "it gave null" : wfFault(schema, got.reply, "its result"));
  if (fault === "") return got.reply;
  wfRun.dead = [...wfRun.dead, "child " + name + ": " + fault];
  log("child " + name + ": " + fault);
  return null;
};
const argsSchema = {
  type: "object",
  properties: {
    who: { type: "string" },
    n: { type: "integer" },
    note: { type: "string" },
    turn: { type: "array", items: { type: "string" } },
  },
  required: ["who", "n"],
  additionalProperties: false,
};
const kidSchema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] };
const wfInput = wfArgs(argsSchema, args);
phase("Agents");
if (wfInput.who === "counter") {
  const wfLabel_counted = "" + wfRun.agents;
  const counted = await wfAsk("counter:" + wfLabel_counted, async () => agent("Count this call.", {
    label: "counter:" + wfLabel_counted,
    phase: "Agents",
    agentType: "wf-mechanical",
    model: "opus",
    effort: "medium",
  }));
  return { agents: wfRun.agents ?? null, dead: wfRun.dead ?? null };
}
if (wfInput.turn != null) {
  let told = [];
  for (const s of wfCapped("chain", 3, wfInput.turn)) {
    const got = await wfAsk("turn:" + s, async () => agent("Say " + s + ".", {
      label: "turn:" + s,
      phase: "Agents",
      agentType: "wf-mechanical",
      model: "opus",
      effort: "medium",
    }));
    told = [...told, ...[(got ?? "nothing") ?? null]];
    if (got === "halt") {
      break;
    }
  }
  return {
    told: told ?? null,
    args: JSON.stringify(wfInput ?? null),
    agents: wfRun.agents ?? null,
    dead: wfRun.dead ?? null,
    dropped: wfRun.dropped ?? null,
  };
}
const one = await wfAsk("one:" + wfInput.who, async () => agent("Say one to " + wfInput.who + ".", {
  label: "one:" + wfInput.who,
  phase: "Agents",
  agentType: "wf-mechanical",
  model: "opus",
  effort: "medium",
}));
const two = await wfStart("two", async () => agent("Say two, " + wfInput.n + " times.", {
  label: "two",
  phase: "Agents",
  agentType: "wf-mechanical",
  model: "opus",
  effort: "medium",
}));
const kid = await wfChild("kid", 1, kidSchema, async () => workflow("child-one", { who: wfInput.who ?? null, wfCap: 1 }));
const more = await parallel(wfCapped("more", 3, ["a", "b"]).map((x) => async () => {
  const r = await wfAsk("more:" + x, async () => agent("Say " + x + ".", {
    label: "more:" + x,
    phase: "Agents",
    agentType: "wf-mechanical",
    model: "opus",
    effort: "medium",
  }));
  return r ?? null;
}));
return {
  one: one ?? null,
  two: two ?? null,
  kid: kid ?? null,
  more: more ?? null,
  agents: wfRun.agents ?? null,
  dead: wfRun.dead ?? null,
  dropped: wfRun.dropped ?? null,
};
// Generated from /Users/oobi/Documents/errand-workflow/test/agents.lang. Change that file, not this one. Checksum bd417d142a48025000ad4914e53cb400fa8a236fa3ed01b68b96844108c174bc.
