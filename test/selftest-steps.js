export const meta = {
  name: "selftest-steps",
  description: "Self-test of errand-workflow: steps",
  phases: [{ title: "Steps" }],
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
const argsSchema = { type: "object", properties: {}, additionalProperties: false };
const wfInput = wfArgs(argsSchema, args);
phase("Steps");
const three = 3;
let none = null;
const few = [1, 2, 3];
log("" + three + " inputs");
const [pa, pb, early] = await parallel([
  async () => {
    return three ?? null;
  },
  async () => {
    return null;
  },
  async () => {
    if (three > 2) {
      return "early";
    }
    return "late";
  },
]);
const most = await parallel(wfCapped("most", 7, [1, 2, 3, 4, 5, 6, 7, 8, 9]).map((x, i) => async () => {
  return x + i;
}));
const gone = await pipeline(wfCapped("gone", 5, few),
  async (x, wf1, i) => {
    if (x === 2) {
      return null;
    }
    return x * 10;
  },
  async (a, x, i) => {
    if (a == null) {
      return null;
    }
    return a + i;
  },
);
const lost = await pipeline(wfCapped("lost", 5, [{ note: "k" }, {}]),
  async (x) => {
    return x.note ?? null;
  },
  async (a, x) => {
    if (a == null) {
      return null;
    }
    return "got " + a;
  },
);
const above = async (n) => {
  for (let r = 1; r <= 5; r += 1) {
    if (r * r > n) {
      return r ?? null;
    }
  }
  return null;
};
const four = await above(10);
const nothing = await above(99);
let sum = 0;
for (let r = 1; r <= 5; r += 1) {
  sum = sum + r;
  if (r >= three) {
    break;
  }
}
let list = [];
for (let r = 1; r <= 3; r += 1) {
  list = [...list, ...[r ?? null]];
}
let arm = "none";
if (three < 2) {
  arm = "then";
} else {
  arm = "other";
}
let turned = 0;
for (const t of wfCapped("turns", 3, [1, 2, 3, 4])) {
  turned = turned + t;
}
let places = [];
for (const [at, t] of wfCapped("indexes", 5, [7, 8, 9]).entries()) {
  places = [...places, ...[at ?? null]];
}
let until = 0;
for (const t of wfCapped("halt", 5, [1, 2, 3])) {
  if (t === 2) {
    break;
  }
  until = until + t;
}
const over = async (n) => {
  for (const t of wfCapped("search", 5, [1, 2, 3])) {
    if (t > n) {
      return t ?? null;
    }
  }
  return null;
};
const two = await over(1);
const beyond = await over(3);
const cases = [
  {
    name: "par, one branch gives null",
    got: JSON.stringify({ pa: pa ?? null, pb: pb ?? null }),
    want: "{\"pa\":3,\"pb\":null}",
  },
  {
    name: "early done in a branch",
    got: JSON.stringify(early ?? null),
    want: "\"early\"",
  },
  {
    name: "fanOut with 9 items and cap 7",
    got: JSON.stringify(most ?? null),
    want: "[1,3,5,7,9,11,13]",
  },
  {
    name: "run.dropped",
    got: JSON.stringify(wfRun.dropped ?? null),
    want: "[\"most: 2 of 9 items are over the cap of 7 and were not started\",\"turns: 1 of 4 items are over the cap of 3 and were not started\"]",
  },
  {
    name: "pipe, a first stage gives null",
    got: JSON.stringify(gone ?? null),
    want: "[10,null,32]",
  },
  {
    name: "pipe, a first stage gives a missing field",
    got: JSON.stringify(lost ?? null),
    want: "[\"got k\",null]",
  },
  {
    name: "helper with done in rounds",
    got: JSON.stringify([four ?? null, nothing ?? null]),
    want: "[4,null]",
  },
  { name: "rounds with stop", got: JSON.stringify(sum ?? null), want: "6" },
  {
    name: "rounds to the cap",
    got: JSON.stringify(list ?? null),
    want: "[1,2,3]",
  },
  { name: "whenElse", got: JSON.stringify(arm ?? null), want: "\"other\"" },
  {
    name: "inTurn with 4 items and cap 3",
    got: JSON.stringify(turned ?? null),
    want: "6",
  },
  {
    name: "inTurn with an index",
    got: JSON.stringify(places ?? null),
    want: "[0,1,2]",
  },
  { name: "inTurn with stop", got: JSON.stringify(until ?? null), want: "1" },
  {
    name: "inTurn with done in a helper",
    got: JSON.stringify([two ?? null, beyond ?? null]),
    want: "[2,null]",
  },
  {
    name: "eachDo with whenElse",
    got: JSON.stringify(few.map((x) => {
      if (x % 2 === 0) {
        return "even";
      } else {
        return "odd";
      }
    })),
    want: "[\"odd\",\"even\",\"odd\"]",
  },
  { name: "wrong on purpose", got: JSON.stringify(three ?? null), want: "4" },
];
const failed = cases.filter((c) => c.got !== c.want);
return { count: cases.length, failed: failed ?? null };
// Generated from /Users/oobi/Documents/errand-workflow/test/selftest.lang. Change that file, not this one. Checksum adbc8463860def5eb4735e88e99e81f6d87cfd422e398d6182b5401126d9df4b.
