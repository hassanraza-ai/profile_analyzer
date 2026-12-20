import test from "node:test";
import assert from "node:assert/strict";
import {
  associations,
  accountStats,
  describe,
  adjust,
  summarize,
  monthComparison,
  day,
  range,
  terms,
  splitTerm,
} from "../src/stats.js";
import { parseCSV } from "../src/csv.js";

test("Unicode words, URLs, repeated terms, and adjacent pairs", () => {
  assert.deepEqual(
    [...terms("Été été! Café 42 #AI https://test.com/a")],
    ["été", "café", "42", "ai"],
  );
  const data = [
    { title: "AI AI tools", views: 9 },
    { title: "Other post", views: 0 },
    { title: "AI!", views: null },
    { title: "", views: 10 },
  ];
  const r = associations(data).find((w) => w.term === "ai");
  assert.equal(r.n, 1);
  assert.equal(r.others, 1);
  assert.ok(Math.abs(r.lift - 900) < 1e-9);
  assert.equal(r.p, undefined);
  assert.equal(
    associations(data, true).find((w) => w.term === "ai tools").n,
    1,
  );
  assert.deepEqual(splitTerm(data, "ai", false), [[data[0]], [data[1]]]);
});
test("Welch interval and p match SciPy 1.17 ttest_ind(log1p(a),log1p(b),equal_var=False)", () => {
  const data = [
    [12, 0, 3, 414, 128, 64, 96, 34, 16, 900, 22, 8],
    [87, 110, 45, 99, 301, 160, 245, 17, 48, 605],
  ];
  const [r] = associations(
    data.flatMap((xs, i) =>
      xs.map((views) => ({ views, title: i ? "b" : "a" })),
    ),
  );
  assert.ok(Math.abs(r.lift + 69.9183999) < 1e-6);
  assert.ok(Math.abs(r.lo + 92.23303751) < 1e-5);
  assert.ok(Math.abs(r.hi - 16.50663507) < 1e-5);
  assert.ok(Math.abs(r.p - 0.07861305141) < 1e-8);
});
test("no test for constant data or an empty comparison group", () => {
  const rows = Array.from({ length: 24 }, (_, i) => ({
    views: 10,
    title: i % 2 ? "all one" : "all two",
  }));
  const results = associations(rows);
  assert.equal(results[0].lift, null);
  assert.ok(results.every((r) => r.p == null));
});
test("BH adjustment accounts for family size and monotonicity", () => {
  const rows = [0.03, 0.04, 0.001, 0.8].map((p) => ({ p }));
  rows.push({});
  adjust(rows);
  assert.deepEqual(
    rows.map((r) => r.q),
    [(0.04 * 4) / 3, (0.04 * 4) / 3, 0.004, 0.8, undefined],
  );
});
test("month adjustment uses overlap and removes month composition effects", () => {
  const a = { date: "2026-01-04", views: 900 },
    b = { date: "2026-02-02", views: 20 };
  const result = monthComparison(
    [a, a, b, { date: "2025-11-20", views: 10 }],
    [a, b, b],
  );
  assert.deepEqual(result, { count: 6, months: 2, lift: 0 });
});
test("complete-case rate, zero counts, quartiles and missing values", () => {
  const r = summarize([
    { views: 0, likes: 0, comments: 0 },
    { views: 10, likes: 1, comments: 1 },
    { views: 100, likes: null, comments: 1 },
    { views: null },
  ]);
  assert.equal(r.total, 110);
  assert.equal(r.rate, 20);
  assert.equal(r.complete, 2);
  assert.deepEqual([r.q1, r.median, r.q3], [5, 10, 55]);
  assert.equal(summarize([]).avg, null);
});
test("date slicing excludes missing and uses half-open UTC bounds", () => {
  const d = Date.parse("2025-01-30");
  const rows = [null, "2025-01-29", "2025-01-30"].map((date) => ({ date }));
  assert.equal(day, 86400000);
  assert.deepEqual(range(rows, 1, d), [rows[1]]);
  assert.equal(range(rows, 0, d).length, 3);
});
test("Studio CSV handles total row, quoted title, thousands and dates", () => {
  const result = parseCSV(
    'Content,Video title,Video publish time,Views,Likes,Comments added\nTotal,,,1300,2,7\nabc,"AI, again","Jan 2, 2026","1,300",,7',
  );
  assert.equal(result.posts.length, 1);
  assert.equal(result.skipped, 1);
  const p = result.posts[0];
  assert.equal(p.title, "AI, again");
  assert.equal(p.views, 1300);
  assert.equal(p.date, "2026-01-02T00:00:00.000Z");
  assert.equal(p.hasTime, false);
  assert.equal(p.likes, null);
});
test("account export aliases and timestamps", () => {
  const r = parseCSV(
    "Tweet text,Impressions,time\nHello,0,2026-05-30T02:00:00+04:00",
  );
  assert.equal(r.metric, "Impressions");
  assert.equal(r.posts[0].date, "2026-05-29T22:00:00.000Z");
  assert.equal(parseCSV("caption,likes\nfoo,2").metric, "Likes");
});
test("rejects invalid data instead of counting missing as zero", () => {
  for (const text of [
    "title,views\nx,-1",
    "title,views,date\nx,2,2025-02-29",
    "title,views\nx,1.2k",
    "title,views\nx,",
    "id,title,views\n1,a,1\n1,b,2",
    "label,views\nx,3",
  ])
    assert.throws(() => parseCSV(text));
});
test("LinkedIn reaction imports stay distinct from likes and views", () => {
  const r = parseCSV("Post text,Reactions,Comments\nNew,4,0\nOther,0,3");
  assert.equal(r.metric, "Reactions");
  assert.equal(r.posts[1].views, 0);
  assert.equal(r.posts[0].comments, 0);
});
test("distribution handles unknowns, zero, tail concentration and interpolation", () => {
  const x = describe([null, 0, 10, 20, 30, 40]);
  assert.equal(x.n, 5);
  assert.equal(x.total, 100);
  assert.equal(x.median, 20);
  assert.equal(x.p90, 36);
  assert.equal(x.peakShare, 40);
  assert.equal(x.deviation, Math.sqrt(200));
  assert.equal(describe([null]).total, null);
  assert.equal(describe([0]).peakShare, null);
});
test("calendar statistics count missing dates separately and weight each metric on available observations", () => {
  const a = accountStats(
    [
      { date: "2025-12-31T01:00:00Z", views: 0, likes: 0 },
      { date: "2026-01-06T02:00:00Z", views: null, comments: 4 },
      { date: null, views: 40, comments: 0 },
    ],
    "Views",
  );
  assert.equal(a.yearly.length, 2);
  assert.equal(a.monthly[0].n, 0);
  assert.equal(a.monthly[1].total, 0);
  assert.equal(a.monthly[0].period, "2026-01");
  assert.equal(a.weekly, 2);
  assert.equal(a.days, 2);
  assert.deepEqual(
    a.measures.map((m) => m.n),
    [2, 1, 2],
  );
  assert.equal(a.measures[0].total, 40);
});
