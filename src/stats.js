import jStat from "jstat";

export const day = 86400000;
export const dated = (p) => Date.parse(p.date);
export const sum = (xs) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs) => (xs.length ? sum(xs) / xs.length : null);
export function quantile(sorted, p) {
  if (!sorted.length) return null;
  const i = p * (sorted.length - 1),
    f = Math.floor(i);
  return sorted[f] + (i - f) * (sorted[Math.ceil(i)] - sorted[f]);
}
export const median = (xs) =>
  quantile(
    [...xs].sort((a, b) => a - b),
    0.5,
  );
export const tokens = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/https?:\/\/\S+/gu, " ")
    .match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{N}]+)*/gu) || [];
export const common = new Set(
  "a am an and are as at be but by can do for from has have he her his how i if in into is it it's me my of on or our out so the their them these they this to up us was we were what when which why will with you your".split(
    " ",
  ),
);
export function terms(title, pairs) {
  const words = tokens(title);
  return new Set(
    pairs ? words.slice(1).map((w, i) => words[i] + " " + w) : words,
  );
}
export function range(rows, days, end) {
  if (!days) return rows;
  return rows.filter((p) => dated(p) >= end - days * day && dated(p) < end);
}
export function summarize(rows) {
  const valid = rows.filter((p) => p.views != null);
  const xs = valid.map((p) => p.views).sort((a, b) => a - b);
  const complete = valid.filter((p) => p.likes != null && p.comments != null);
  const denom = sum(complete.map((p) => p.views));
  return {
    count: rows.length,
    n: xs.length,
    total: xs.length ? sum(xs) : null,
    avg: mean(xs),
    median: quantile(xs, 0.5),
    q1: quantile(xs, 0.25),
    q3: quantile(xs, 0.75),
    rate: denom
      ? (100 * sum(complete.map((p) => p.likes + p.comments))) / denom
      : null,
    complete: complete.length,
    commentCount: rows.filter((p) => p.comments != null).length,
    comments: mean(rows.map((p) => p.comments).filter((x) => x != null)),
  };
}
export function adjust(rows) {
  const tests = rows.filter((r) => r.p != null).sort((a, b) => a.p - b.p);
  let q = 1;
  for (let i = tests.length - 1; i >= 0; i--) {
    q = Math.min(q, (tests[i].p * tests.length) / (i + 1));
    tests[i].q = q;
  }
}
function moments() {
  return { n: 0, total: 0, log: 0, squares: 0 };
}
function add(group, x, y) {
  group.n++;
  group.total += x;
  group.log += y;
  group.squares += y * y;
}
function variance(g) {
  return Math.max(0, (g.squares - (g.log * g.log) / g.n) / (g.n - 1));
}
function compare(a, b) {
  if (!b.n) return { lift: null };
  const diff = a.log / a.n - b.log / b.n;
  const lift = Math.expm1(diff) * 100;
  if (Math.min(a.n, b.n) < 10) return { lift };
  const u = variance(a) / a.n,
    v = variance(b) / b.n;
  if (u + v < 1e-12) return { lift };
  const se = Math.sqrt(u + v);
  const df = (u + v) ** 2 / ((u * u) / (a.n - 1) + (v * v) / (b.n - 1));
  const margin = jStat.studentt.inv(0.975, df) * se;
  return {
    lift,
    lo: 100 * Math.expm1(diff - margin),
    hi: 100 * Math.expm1(diff + margin),
    p: Math.min(1, 2 * jStat.studentt.cdf(-Math.abs(diff) / se, df)),
  };
}
export function associations(rows, pairs = false) {
  const all = moments(),
    map = new Map();
  for (const post of rows) {
    if (post.views == null || !tokens(post.title).length) continue;
    const x = post.views,
      y = Math.log1p(x);
    add(all, x, y);
    for (const term of terms(post.title, pairs)) {
      if (!map.has(term)) map.set(term, moments());
      add(map.get(term), x, y);
    }
  }
  const results = [];
  for (const [term, a] of map) {
    const b = {
      n: all.n - a.n,
      total: all.total - a.total,
      log: all.log - a.log,
      squares: all.squares - a.squares,
    };
    results.push({
      term,
      n: a.n,
      others: b.n,
      avg: a.total / a.n,
      baseline: b.n ? b.total / b.n : null,
      ...compare(a, b),
    });
  }
  adjust(results);
  return results;
}
export function splitTerm(rows, term, pairs) {
  const yes = [],
    no = [];
  for (const p of rows) {
    if (p.views == null || !tokens(p.title).length) continue;
    (terms(p.title, pairs).has(term) ? yes : no).push(p);
  }
  return [yes, no];
}

// Fixed-effects estimate for the binary term indicator with publication month intercepts.
// Each stratum contributes information in proportion to nWith * nWithout / n.
export function monthComparison(yes, no) {
  const groups = new Map();
  for (const [i, group] of [yes, no].entries()) {
    for (const post of group) {
      if (!post.date) continue;
      const key = post.date.slice(0, 7);
      if (!groups.has(key)) groups.set(key, [[], []]);
      groups.get(key)[i].push(Math.log1p(post.views));
    }
  }
  let weighted = 0,
    weight = 0,
    months = 0,
    count = 0;
  for (const [a, b] of groups.values()) {
    if (!a.length || !b.length) continue;
    const w = (a.length * b.length) / (a.length + b.length);
    weighted += w * (mean(a) - mean(b));
    weight += w;
    months++;
    count += a.length + b.length;
  }
  return {
    months,
    count,
    lift: weight ? 100 * Math.expm1(weighted / weight) : null,
  };
}

// Descriptive statistics for the observed posts only. Every measure has
// its own denominator because the platform may hide individual counters.
export function describe(values) {
  const data = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = data.length;
  const avg = mean(data);
  const total = n ? sum(data) : null;
  const peakSize = Math.ceil(n / 10);
  return {
    n,
    total,
    mean: avg,
    min: data[0] ?? null,
    p10: quantile(data, 0.1),
    q1: quantile(data, 0.25),
    median: quantile(data, 0.5),
    q3: quantile(data, 0.75),
    p90: quantile(data, 0.9),
    p95: quantile(data, 0.95),
    max: data.at(-1) ?? null,
    deviation: n ? Math.sqrt(sum(data.map((v) => (v - avg) ** 2)) / n) : null,
    peakSize,
    peakShare: total ? (100 * sum(data.slice(n - peakSize))) / total : null,
  };
}

export function accountStats(rows, metric) {
  const columns = [[metric, "views"]];
  if (!["Reactions", "Likes"].includes(metric))
    columns.push(["Likes", "likes"]);
  columns.push(["Comments / replies", "comments"]);
  const measures = columns.map(([name, key]) => ({
    name,
    ...describe(rows.map((p) => p[key])),
  }));
  const months = new Map(),
    years = new Map(),
    days = new Set();
  const byDate = rows.filter((p) => p.date).sort((a, b) => dated(a) - dated(b));
  for (const p of byDate) {
    days.add(p.date.slice(0, 10));
    for (const [groups, key] of [
      [months, p.date.slice(0, 7)],
      [years, p.date.slice(0, 4)],
    ]) {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
  }
  const cohorts = (groups) =>
    [...groups].reverse().map(([period, posts]) => ({
      period,
      posts: posts.length,
      ...describe(posts.map((p) => p.views)),
    }));
  const start = byDate[0]?.date,
    end = byDate.at(-1)?.date;
  const span = days.size
    ? 1 + (Date.parse(end.slice(0, 10)) - Date.parse(start.slice(0, 10))) / day
    : 0;
  return {
    measures,
    monthly: cohorts(months),
    yearly: cohorts(years),
    start,
    end,
    days: days.size,
    dated: byDate.length,
    span,
    weekly: span ? (7 * byDate.length) / span : null,
  };
}
