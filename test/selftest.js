export const meta = {
  name: "selftest",
  description: "Self-test of errand-workflow: values",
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
const wfUnique = (xs, key) => {
  const seen = new Set();
  return xs.filter((x, i) => {
    const k = key(x, i);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
const wfCountBy = (xs, key) => {
  const counts = new Map();
  xs.forEach((x, i) => {
    const k = key(x, i);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  });
  return Object.fromEntries(counts);
};
const wfShards = (n, xs) => {
  const k = Math.max(1, Math.min(Math.floor(n) || 1, xs.length));
  return xs.length === 0 ? [] : Array.from({ length: k }, (_, s) =>
    Array.from({ length: Math.ceil((xs.length - s) / k) }, (_, i) => xs[s + i * k]));
};
const wfHead = (t, n) => t.slice(0, n).replace(/[\uD800-\uDBFF]$/, "");
const wfTail = (t, n) => (n === 0 ? "" : t.slice(-n).replace(/^[\uDC00-\uDFFF]/, ""));
const wfClip = (t, n, mark) => (t.length <= n ? t : wfHead(t, n) + mark);
const wfLook = (m, k) => (Object.hasOwn(m, k) ? (m[k] ?? null) : null);
const argsSchema = { type: "object", properties: {}, additionalProperties: false };
const selftestPrompt = (slots) => [
  "Hello " + slots.who + ", `code` ${x} {y} 'q' \"w\" \\n",
  "",
  "" + slots.n + " of " + slots.n + " ]]",
].join("\n");
const wfInput = wfArgs(argsSchema, args);
const s = "abc";
const hard = "q\"b\\s\nn\u2028e";
const three = 3;
let none = null;
const r = {};
const nums = [10, 9, 1];
const words = ["9", "10", "b", "a"];
const empty = [];
const rows = [{ id: "b", n: 2 }, { id: "a", n: 10 }, { id: "c", n: 2 }, { id: "b", n: 9 }];
const one = { id: "a", n: 2 };
const byId = Object.fromEntries(rows.map((x, i) => [x.id, i ?? null]));
const key = "constructor";
const found = (nums.find((x) => x < 10) ?? null);
const total = (budget.total ?? null);
const left = (budget.total == null ? null : budget.remaining());
const cases = [
  {
    name: "text with quotes, a backslash, a line break and U+2028",
    got: JSON.stringify(hard ?? null),
    want: "\"q\\\"b\\\\s\\nn\u2028e\"",
  },
  { name: "numbers", got: JSON.stringify([3, -1, 0]), want: "[3,-1,0]" },
  { name: "flags", got: JSON.stringify([true, false]), want: "[true,false]" },
  { name: "null", got: JSON.stringify(null), want: "null" },
  { name: "path", got: JSON.stringify(one.id ?? null), want: "\"a\"" },
  {
    name: "get",
    got: JSON.stringify({ id: s ?? null }.id ?? null),
    want: "\"abc\"",
  },
  {
    name: "say",
    got: JSON.stringify(["" + s + ":" + three, "" + three, "n" + one.n]),
    want: "[\"abc:3\",\"3\",\"n2\"]",
  },
  {
    name: "fill",
    got: JSON.stringify(["N: " + (three + 1) + "!", "" + (none != null ? "a" : "b")]),
    want: "[\"N: 4!\",\"b\"]",
  },
  {
    name: "file",
    got: JSON.stringify(selftestPrompt({ who: s ?? null, n: three ?? null })),
    want: "\"Hello abc, `code` ${x} {y} 'q' \\\"w\\\" \\\\n\\n\\n3 of 3 ]]\"",
  },
  {
    name: "record keeps the key order",
    got: JSON.stringify({ z: 1, ...one, id: "new", "a-b": 2, none: none ?? null }),
    want: "{\"z\":1,\"id\":\"new\",\"n\":2,\"a-b\":2,\"none\":null}",
  },
  {
    name: "record, a missing field is null and its key stays",
    got: JSON.stringify({ note: r.note ?? null, k: 1 }),
    want: "{\"note\":null,\"k\":1}",
  },
  {
    name: "record, a spread adds no key for a missing field",
    got: JSON.stringify({ ...r, k: 1 }),
    want: "{\"k\":1}",
  },
  {
    name: "record, a key two times has its first place and its last value",
    got: JSON.stringify({ id: 1, ...one, id: 2 }),
    want: "{\"id\":2,\"n\":2}",
  },
  {
    name: "look in a table",
    got: JSON.stringify([
      wfLook({ abc: "yes", x: "no" }, s) ?? null,
      wfLook({ abc: "yes", x: "no" }, key) ?? null,
    ]),
    want: "[\"yes\",null]",
  },
  {
    name: "look in a map",
    got: JSON.stringify([
      wfLook(byId, one.id) ?? null,
      wfLook(byId, s) ?? null,
      wfLook(byId, key) ?? null,
    ]),
    want: "[1,null,null]",
  },
  {
    name: "mapOf, the last one wins",
    got: JSON.stringify(byId ?? null),
    want: "{\"b\":3,\"a\":1,\"c\":2}",
  },
  {
    name: "rowsOf",
    got: JSON.stringify(Object.entries(byId).map(([key, value]) => ({ key, value }))),
    want: "[{\"key\":\"b\",\"value\":3},{\"key\":\"a\",\"value\":1},{\"key\":\"c\",\"value\":2}]",
  },
  {
    name: "rowsOf, whole numbers come first",
    got: JSON.stringify(Object.entries(Object.fromEntries(["x", "2", "1"].map((t) => [t, t ?? null]))).map(([key, value]) => ({ key, value })).map((row) => row.key ?? null)),
    want: "[\"1\",\"2\",\"x\"]",
  },
  {
    name: "itemAt",
    got: JSON.stringify([
      (nums.at(0) ?? null),
      (nums.at(-1) ?? null),
      (nums.at(3) ?? null),
      (nums.at(-4) ?? null),
      (nums.at(0) ?? null),
      (nums.at(-1) ?? null),
    ]),
    want: "[10,1,null,null,10,1]",
  },
  {
    name: "firstOf the empty list",
    got: JSON.stringify((empty.at(0) ?? null)),
    want: "null",
  },
  {
    name: "compare numbers",
    got: JSON.stringify([three < 3, three <= 3, three > 2, three >= 4, three === 3, three !== 3]),
    want: "[false,true,true,false,true,false]",
  },
  {
    name: "compare texts",
    got: JSON.stringify([s === "abc", s !== "abd"]),
    want: "[true,true]",
  },
  {
    name: "arithmetic",
    got: JSON.stringify([10 - (5 - 2), 10 - 5 - 2, (1 + 2) * 4, 1 + 2 * 4, 10 - (1 + 2)]),
    want: "[7,3,12,9,7]",
  },
  {
    name: "addition keeps the right operand together",
    got: JSON.stringify([
      9007199254740991 + (2 - 2),
      [9007199254740991, 2].reduce((wfSum, x, i) => wfSum + (x - i * 2), 0),
    ]),
    want: "[9007199254740991,9007199254740991]",
  },
  {
    name: "minOf, maxOf",
    got: JSON.stringify([Math.min(three, 5), Math.max(three, 5)]),
    want: "[3,5]",
  },
  {
    name: "logic",
    got: JSON.stringify([
      true,
      false,
      true && false,
      true || false,
      (true || false) && !false,
      !(true && false),
    ]),
    want: "[true,false,false,true,true,true]",
  },
  {
    name: "given",
    got: JSON.stringify([none != null, r.note != null, found != null, none == null, found == null]),
    want: "[false,false,true,true,false]",
  },
  {
    name: "choose",
    got: JSON.stringify([(three > 2 ? "yes" : "no") ?? null, (three > 3 ? "yes" : "no") ?? null]),
    want: "[\"yes\",\"no\"]",
  },
  {
    name: "orElse",
    got: JSON.stringify([
      (none ?? "d") ?? null,
      (r.note ?? "d") ?? null,
      ((none ?? r.note) ?? "e") ?? null,
    ]),
    want: "[\"d\",\"d\",\"e\"]",
  },
  {
    name: "divUp, modOf",
    got: JSON.stringify([
      Math.ceil(7 / 3),
      Math.ceil(6 / 3),
      Math.ceil(0 / 3),
      Math.ceil((1 + 3) / 3),
      7 % 3,
      (4 + 4) % 3,
    ]),
    want: "[3,2,0,2,1,2]",
  },
  {
    name: "each",
    got: JSON.stringify([nums.map((x) => x + 1), nums.map((x, i) => x * i)]),
    want: "[[11,10,2],[0,9,2]]",
  },
  {
    name: "each gives records",
    got: JSON.stringify(rows.map((x) => ({ id: x.id ?? null }))),
    want: "[{\"id\":\"b\"},{\"id\":\"a\"},{\"id\":\"c\"},{\"id\":\"b\"}]",
  },
  {
    name: "flatEach",
    got: JSON.stringify(nums.flatMap((x, i) => [x ?? null, i ?? null])),
    want: "[10,0,9,1,1,2]",
  },
  {
    name: "keepIf",
    got: JSON.stringify([nums.filter((x) => x > 1), nums.filter((x, i) => i > 1)]),
    want: "[[10,9],[1]]",
  },
  {
    name: "someOf, every",
    got: JSON.stringify([
      nums.some((x) => x > 9),
      nums.every((x) => x > 9),
      empty.some((x) => x === "a"),
      empty.every((x) => x === "a"),
    ]),
    want: "[true,false,false,true]",
  },
  {
    name: "findIn",
    got: JSON.stringify([(nums.find((x) => x < 10) ?? null), (nums.find((x) => x > 10) ?? null)]),
    want: "[9,null]",
  },
  {
    name: "sort of numbers, 9 before 10",
    got: JSON.stringify(nums.toSorted(wfByKey((x) => x))),
    want: "[1,9,10]",
  },
  {
    name: "sort of texts, 10 before 9",
    got: JSON.stringify(words.toSorted(wfByKey((x) => x))),
    want: "[\"10\",\"9\",\"a\",\"b\"]",
  },
  {
    name: "sort keeps the order of equal keys",
    got: JSON.stringify(rows.toSorted(wfByKey((x) => x.n)).map((y) => "" + y.id + y.n)),
    want: "[\"b2\",\"c2\",\"b9\",\"a10\"]",
  },
  {
    name: "sortDown keeps the order of equal keys",
    got: JSON.stringify(rows.toSorted(wfByKey((x) => x.n, -1)).map((y) => "" + y.id + y.n)),
    want: "[\"a10\",\"b9\",\"b2\",\"c2\"]",
  },
  {
    name: "sort does not change its input",
    got: JSON.stringify(nums ?? null),
    want: "[10,9,1]",
  },
  {
    name: "uniqueBy keeps the first one",
    got: JSON.stringify(wfUnique(rows, (x) => x.id ?? null).map((y) => y.n ?? null)),
    want: "[2,10,2]",
  },
  {
    name: "uniqueBy keeps the first item whose key is no number",
    got: JSON.stringify(wfUnique(words, (x) => x - 0)),
    want: "[\"9\",\"10\",\"b\"]",
  },
  {
    name: "sumOf",
    got: JSON.stringify([
      nums.reduce((wfSum, x) => wfSum + x, 0),
      nums.slice(0, 0).reduce((wfSum, x) => wfSum + x, 0),
    ]),
    want: "[20,0]",
  },
  {
    name: "countBy",
    got: JSON.stringify(wfCountBy(rows, (x) => x.id ?? null)),
    want: "{\"b\":2,\"a\":1,\"c\":1}",
  },
  {
    name: "countBy accepts object names as keys",
    got: JSON.stringify(wfCountBy(["constructor", "__proto__", "constructor"], (x) => x ?? null)),
    want: "{\"constructor\":2,\"__proto__\":1}",
  },
  {
    name: "eachDo",
    got: JSON.stringify(nums.map((x, i) => {
      if (x > 9) {
        return 0;
      }
      const y = x + i;
      return y ?? null;
    })),
    want: "[0,10,3]",
  },
  {
    name: "notNull",
    got: JSON.stringify([none ?? null, s ?? null].filter((x) => x != null)),
    want: "[\"abc\"]",
  },
  {
    name: "countOf",
    got: JSON.stringify([nums.length, s.length, empty.length]),
    want: "[3,3,0]",
  },
  {
    name: "slice, take, drop",
    got: JSON.stringify([
      nums.slice(1, 2),
      nums.slice(1),
      nums.slice(0, 2),
      nums.slice(2),
      nums.slice(0, 0),
      nums.slice(5),
    ]),
    want: "[[9],[9,1],[10,9],[1],[],[]]",
  },
  { name: "append", got: JSON.stringify([...nums, ...[4]]), want: "[10,9,1,4]" },
  {
    name: "hasItem",
    got: JSON.stringify([words.includes("a"), words.includes(s ?? null)]),
    want: "[true,false]",
  },
  {
    name: "shards",
    got: JSON.stringify(wfShards(2, words)),
    want: "[[\"9\",\"b\"],[\"10\",\"a\"]]",
  },
  {
    name: "shards with 0 lanes",
    got: JSON.stringify(wfShards(0, words)),
    want: "[[\"9\",\"10\",\"b\",\"a\"]]",
  },
  {
    name: "shards, 2.5 lanes count as 2 and no number counts as 1",
    got: JSON.stringify([wfShards("2.5", words), wfShards(s, words)]),
    want: "[[[\"9\",\"b\"],[\"10\",\"a\"]],[[\"9\",\"10\",\"b\",\"a\"]]]",
  },
  {
    name: "shards with more lanes than items",
    got: JSON.stringify(wfShards(9, words.slice(0, 2))),
    want: "[[\"9\"],[\"10\"]]",
  },
  {
    name: "shards of the empty list",
    got: JSON.stringify(wfShards(3, empty)),
    want: "[]",
  },
  {
    name: "joinWith",
    got: JSON.stringify([words.join(", "), empty.join(", ")]),
    want: "[\"9, 10, b, a\",\"\"]",
  },
  { name: "splitOn", got: JSON.stringify(s.split("b")), want: "[\"a\",\"c\"]" },
  {
    name: "json, a missing field is null and its key stays",
    got: JSON.stringify(JSON.stringify({ n: three ?? null, note: r.note ?? null })),
    want: "\"{\\\"n\\\":3,\\\"note\\\":null}\"",
  },
  {
    name: "jsonWide",
    got: JSON.stringify(JSON.stringify({ n: three ?? null }, null, 2)),
    want: "\"{\\n  \\\"n\\\": 3\\n}\"",
  },
  {
    name: "json of a missing field",
    got: JSON.stringify([
      JSON.stringify(r.note ?? null),
      JSON.stringify(r.note ?? null, null, 1),
      wfHead(JSON.stringify(r.note ?? null), 2),
    ]),
    want: "[\"null\",\"null\",\"nu\"]",
  },
  {
    name: "clip",
    got: JSON.stringify([wfHead(s, 2), wfHead(s, 3), wfHead(s, 9), wfHead(s, 0)]),
    want: "[\"ab\",\"abc\",\"abc\",\"\"]",
  },
  {
    name: "clipTail",
    got: JSON.stringify([wfTail(s, 2), wfTail(s, 3), wfTail(s, 9), wfTail(s, 0)]),
    want: "[\"bc\",\"abc\",\"abc\",\"\"]",
  },
  {
    name: "clipMark",
    got: JSON.stringify([wfClip(s, 2, "+"), wfClip(s, 3, "+")]),
    want: "[\"ab+\",\"abc\"]",
  },
  {
    name: "lower, trim",
    got: JSON.stringify(["AbC".toLowerCase(), " a b ".trim()]),
    want: "[\"abc\",\"a b\"]",
  },
  {
    name: "hasText",
    got: JSON.stringify([s.includes("bc"), s.includes("x")]),
    want: "[true,false]",
  },
  {
    name: "hasCount",
    got: JSON.stringify(["3 wrong", "0 wrong", "10 wrong", "wrong"].map((t) => /[1-9][0-9]* wrong/.test(t))),
    want: "[true,false,true,false]",
  },
  {
    name: "hasCount with a point",
    got: JSON.stringify(["2 a.b", "2 axb"].map((t) => /[1-9][0-9]* a\.b/.test(t))),
    want: "[true,false]",
  },
  {
    name: "budget",
    got: JSON.stringify([budget.spent() >= 0, (total != null) === (left != null)]),
    want: "[true,true]",
  },
  {
    name: "run",
    got: JSON.stringify({
      agents: wfRun.agents ?? null,
      dead: wfRun.dead ?? null,
      dropped: wfRun.dropped ?? null,
    }),
    want: "{\"agents\":0,\"dead\":[],\"dropped\":[]}",
  },
  { name: "wrong on purpose", got: JSON.stringify(s ?? null), want: "\"abd\"" },
];
const failed = cases.filter((c) => c.got !== c.want);
return { count: cases.length, failed: failed ?? null };
// Generated from /Users/oobi/Documents/errand-workflow/test/selftest.lang. Change that file, not this one. Checksum ff3a36b4039e9cd1da1b3e18d993b7a7b5c83e0e5359027242ead10a99419b9b.
