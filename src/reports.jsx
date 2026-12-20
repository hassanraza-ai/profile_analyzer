import React, { useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  Search,
  Download,
  FileText,
} from "lucide-react";
import { Select, InfoButton, fmt, compact, percent, date } from "./charts.jsx";
import {
  common,
  splitTerm,
  summarize,
  tokens,
  monthComparison,
} from "./stats.js";
import { download } from "./csv.js";

const pretty = (w) =>
  w
    .replace(
      /\b(ai|iphone|macbook)\b/g,
      (x) => ({ ai: "AI", iphone: "iPhone", macbook: "MacBook" })[x],
    )
    .replace(/^./u, (c) => c.toUpperCase());
const rate = (p) =>
  p.views && p.likes != null && p.comments != null
    ? ((p.likes + p.comments) / p.views) * 100
    : null;
const sorted = (xs, key, desc = true) =>
  [...xs].sort((a, b) =>
    a[key] == null
      ? 1
      : b[key] == null
        ? -1
        : (typeof a[key] === "string"
            ? a[key].localeCompare(b[key])
            : a[key] - b[key]) * (desc ? -1 : 1),
  );
const prob = (x) => (x == null ? "—" : x < 0.001 ? "<0.001" : x.toFixed(3));
function SearchBox({ placeholder, value, onChange }) {
  return (
    <label className="search">
      <Search size={16} />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function Pager({ n, page, setPage }) {
  return (
    <div className="pager">
      {n
        ? fmt(page * 10 + 1) +
          "–" +
          fmt(Math.min(page * 10 + 10, n)) +
          " of " +
          fmt(n)
        : "No results"}
      <button
        className="icon"
        aria-label="Previous page"
        disabled={!page}
        onClick={() => setPage(page - 1)}
      >
        <ChevronLeft size={18} />
      </button>
      <button
        className="icon"
        aria-label="Next page"
        disabled={(page + 1) * 10 >= n}
        onClick={() => setPage(page + 1)}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
export function TopWords({ words, metric, go, open, info }) {
  let best = sorted(
    words.filter((w) => !common.has(w.term) && w.n >= 3 && w.others >= 3),
    "lift",
  ).slice(0, 5);
  const frequency = !best.length;
  if (frequency)
    best = sorted(
      words.filter((w) => !common.has(w.term)),
      "n",
    ).slice(0, 5);
  const max = Math.max(
    1,
    ...best.map((w) => (frequency ? w.n : Math.abs(w.lift))),
  );
  return (
    <article className="card panel topwords">
      <div className="sectionHead">
        <h2>
          Top words <InfoButton onClick={info} />
        </h2>
        <button className="link" onClick={() => go("Word analysis")}>
          View all <ArrowRight />
        </button>
      </div>
      <p>
        {frequency
          ? "Posts containing each word · limited sample"
          : "Estimated " + metric.toLowerCase() + " lift by word"}
      </p>
      <div className="bars">
        {best.length ? (
          best.map((w) => (
            <button
              key={w.term}
              onClick={() => open(w, false)}
              title={w.n + " posts · See full comparison"}
            >
              <span>{pretty(w.term)}</span>
              <div>
                <i
                  style={{
                    width:
                      ((frequency ? w.n : Math.abs(w.lift)) / max) * 100 + "%",
                    background:
                      !frequency && w.lift < 0 ? "#f78c82" : undefined,
                  }}
                />
              </div>
              <b className={!frequency && w.lift < 0 ? "negative" : "positive"}>
                {frequency ? w.n : percent(w.lift)}
              </b>
            </button>
          ))
        ) : (
          <p>
            Requires at least three posts with and three without a word. See all
            words for smaller groups.
          </p>
        )}
      </div>
    </article>
  );
}
export function postExport(rows, metric, source) {
  download(
    "profile-content",
    rows.map((p) => ({
      source,
      id: p.id,
      title: p.title,
      date: p.date,
      [metric]: p.views,
      ...(["Likes", "Reactions"].includes(metric)
        ? {}
        : { likes: p.likes, engagement_percent: rate(p) }),
      comments: p.comments,
      url: p.url,
    })),
  );
}
function PostsTable({ posts, metric, video, open }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>{video ? "Video title" : "Post"}</th>
            <th>Published</th>
            <th>{metric}</th>
            {!["Likes", "Reactions"].includes(metric) && <th>Likes</th>}
            <th>Comments</th>
            {!["Likes", "Reactions"].includes(metric) && <th>Engagement</th>}
            <th />
          </tr>
        </thead>
        <tbody>
          {posts.map((p, i) => (
            <tr key={i} onClick={() => open(p)}>
              <td>
                <button className="titleCell">
                  {p.image ? (
                    <img src={p.image} alt="" />
                  ) : (
                    <FileText size={17} />
                  )}
                  <span>{p.title || "Untitled post"}</span>
                </button>
              </td>
              <td>{date(p.date, true)}</td>
              <td className="bold">{fmt(p.views)}</td>
              {!["Likes", "Reactions"].includes(metric) && (
                <td>{fmt(p.likes)}</td>
              )}
              <td>{fmt(p.comments)}</td>
              {!["Likes", "Reactions"].includes(metric) && (
                <td>{rate(p) == null ? "—" : fmt(rate(p), 2) + "%"}</td>
              )}
              <td>
                <ChevronRight size={16} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!posts.length && <p className="empty">No matching content.</p>}
    </div>
  );
}
export function Content({
  rows,
  metric,
  video,
  go,
  open,
  short = false,
  source,
}) {
  const [q, setQ] = useState(""),
    [sort, setSort] = useState("views"),
    [page, setPage] = useState(0);
  const items = sorted(
    rows.filter((p) => p.title.toLowerCase().includes(q.toLowerCase())),
    sort,
  );
  const s = summarize(rows);
  return (
    <>
      <article className="card">
        <div className="sectionHead padded">
          <h2>
            {short ? (video ? "Top videos" : "Top posts") : "Content library"}
          </h2>
          {short ? (
            <button className="link" onClick={() => go("Content")}>
              View all <ArrowRight />
            </button>
          ) : (
            <div className="controls">
              <SearchBox
                placeholder="Search content"
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setPage(0);
                }}
              />
              <Select
                label="Sort posts"
                value={sort}
                onChange={(v) => {
                  setSort(v);
                  setPage(0);
                }}
                items={["views", "date", "likes", "comments"]
                  .filter(
                    (k) =>
                      k !== "likes" || !["Likes", "Reactions"].includes(metric),
                  )
                  .map((k) => [
                    k,
                    {
                      views: metric,
                      date: "Newest",
                      likes: "Likes",
                      comments: "Comments",
                    }[k],
                  ])}
                icon={ArrowUpDown}
              />
              <button
                className="btn"
                disabled={!items.length}
                onClick={() => postExport(items, metric, source)}
              >
                <Download size={15} /> CSV
              </button>
            </div>
          )}
        </div>
        <PostsTable
          {...{ metric, video, open }}
          posts={
            short ? items.slice(0, 5) : items.slice(page * 10, page * 10 + 10)
          }
        />
        {!short && <Pager page={page} setPage={setPage} n={items.length} />}
      </article>
      {!short && (
        <article className="card padded">
          <h2>{metric} distribution</h2>
          <p>
            Middle 50% of measured posts · {fmt(s.n)} of {fmt(rows.length)}{" "}
            posts with counts
          </p>
          <Stats
            data={{
              "25th percentile": fmt(s.q1, 2),
              Median: fmt(s.median, 2),
              "75th percentile": fmt(s.q3, 2),
            }}
          />
        </article>
      )}
    </>
  );
}
export function wordExport(items, metric, source, pairs) {
  download(
    pairs ? "phrases" : "words",
    items.map((w) => ({
      source,
      metric,
      term: w.term,
      with: w.n,
      without: w.others,
      mean_with: w.avg,
      mean_without: w.baseline,
      lift_percent: w.lift,
      lower_95: w.lo,
      upper_95: w.hi,
      p: w.p,
      q: w.q,
    })),
  );
}
export function Words({ words, pairs, setPairs, metric, info, open, source }) {
  const [q, setQ] = useState(""),
    [sort, setSort] = useState("n"),
    [min, setMin] = useState(1),
    [page, setPage] = useState(0),
    [hide, setHide] = useState(false);
  const shown = sorted(
    words.filter(
      (w) =>
        w.n >= min &&
        w.term.includes(q.toLowerCase()) &&
        (!hide || !common.has(w.term)),
    ),
    sort,
    sort !== "q",
  );
  function change(set) {
    return (v) => {
      set(v);
      setPage(0);
    };
  }
  return (
    <article className="card">
      <div className="padded">
        <div className="sectionHead">
          <h2>
            Word analysis <InfoButton onClick={info} />
          </h2>
          <button
            className="btn"
            disabled={!shown.length}
            onClick={() => wordExport(shown, metric, source, pairs)}
          >
            <Download size={15} /> CSV
          </button>
        </div>
        <p>
          Compare {metric.toLowerCase()} for posts with and without a term.
          Select a row for medians and examples. Estimates with fewer than 10
          posts on either side are descriptive only.
        </p>
        <div className="controls">
          <SearchBox
            placeholder="Find a term"
            value={q}
            onChange={change(setQ)}
          />
          <Select
            label="Term type"
            value={pairs}
            onChange={change(setPairs)}
            items={[
              [false, "Words"],
              [true, "Phrases"],
            ]}
          />
          <Select
            label="Minimum posts"
            value={min}
            onChange={change(setMin)}
            items={[1, 3, 5, 10, 20].map((n) => [
              n,
              n === 1 ? "All terms" : n + "+ posts",
            ])}
          />
          <Select
            label="Sort terms"
            value={sort}
            onChange={change(setSort)}
            items={[
              ["lift", "Highest lift"],
              ["n", "Most used"],
              ["q", "Lowest q"],
              ["avg", "Highest average"],
            ]}
          />
          {!pairs && (
            <label className="checkbox">
              <input
                type="checkbox"
                checked={hide}
                onChange={(e) => change(setHide)(e.target.checked)}
              />
              Hide common words
            </label>
          )}
        </div>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Term</th>
              <th>With / without</th>
              <th>Avg. with</th>
              <th>Avg. without</th>
              <th>Lift</th>
              <th>95% interval</th>
              <th>BH q</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.slice(page * 10, page * 10 + 10).map((w) => (
              <tr key={w.term} onClick={() => open(w, pairs)}>
                <td>
                  <button className="term">{w.term}</button>
                </td>
                <td>
                  {w.n} / {w.others}
                </td>
                <td>{fmt(w.avg, 1)}</td>
                <td>{fmt(w.baseline, 1)}</td>
                <td
                  className={
                    w.lift > 0 ? "positive" : w.lift < 0 ? "negative" : ""
                  }
                >
                  {percent(w.lift)}
                </td>
                <td>
                  {w.lo == null ? "—" : percent(w.lo) + " to " + percent(w.hi)}
                </td>
                <td>{prob(w.q)}</td>
                <td>
                  <ChevronRight size={16} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} setPage={setPage} n={shown.length} />
    </article>
  );
}
export function Stats({ data }) {
  return (
    <div className="stats">
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}
export function WordDetail({ w, pairs, rows, metric, open }) {
  const [yes, no] = splitTerm(rows, w.term, pairs);
  const a = summarize(yes),
    b = summarize(no),
    matched = monthComparison(yes, no);
  return (
    <>
      <h2>“{w.term}”</h2>
      <p>Comparing {metric.toLowerCase()} in the selected posts</p>
      <Stats
        data={{
          "Estimated lift": percent(w.lift),
          "95% interval":
            w.lo != null ? percent(w.lo) + " to " + percent(w.hi) : "—",
          "p / adjusted q": prob(w.p) + " / " + prob(w.q),
        }}
      />
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Group</th>
              <th>Posts</th>
              <th>Mean</th>
              <th>Median</th>
            </tr>
          </thead>
          <tbody>
            {[a, b].map((s, i) => (
              <tr key={i}>
                <td>{i ? "Without" : "With"}</td>
                <td>{s.n}</td>
                <td>{fmt(s.avg, 1)}</td>
                <td>{fmt(s.median, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {!no.length
          ? "All measured posts use this term. No comparison is possible."
          : w.lo == null
            ? "Exploratory only. Too few posts or too little variation to estimate uncertainty."
            : w.q < 0.05
              ? "Passes the 5% Benjamini–Hochberg threshold."
              : "Does not pass the 5% Benjamini–Hochberg threshold."}{" "}
        Lift compares geometric means of {metric.toLowerCase()} + 1. Topic,
        timing and audience can explain associations.
      </p>
      <h3>Does timing change the result?</h3>
      <p>
        {matched.months ? (
          <>
            <b>{percent(matched.lift)} within-month lift</b> across{" "}
            {matched.count} posts in {matched.months} shared publication{" "}
            {matched.months === 1 ? "month" : "months"}. This descriptive check
            compares posts from the same month, weighting months by the size and
            balance of the groups. It cannot remove all age or topic
            differences.
          </>
        ) : (
          "There are no dated months with both groups to compare."
        )}
      </p>
      <h3>Posts with this term</h3>
      {sorted(yes, "views").map((p, i) => (
        <button key={i} className="row" onClick={() => open(p)}>
          <span>{p.title}</span>
          <b>{fmt(p.views)}</b>
        </button>
      ))}
    </>
  );
}
export function PostDetail({ p, metric, words, open }) {
  return (
    <>
      <h2>Post details</h2>
      <p>
        {date(p.date, true)}{" "}
        {p.date && p.hasTime !== false && p.date.slice(11, 16) + " UTC"}
      </p>
      <h3>{p.title || "Untitled"}</h3>
      <Stats
        data={{
          [metric]: fmt(p.views),
          ...(["Likes", "Reactions"].includes(metric)
            ? {}
            : { Likes: fmt(p.likes) }),
          Comments: fmt(p.comments),
        }}
      />
      <h3>Words in this post</h3>
      <p>Select a word to compare its use across the selected period.</p>
      <div className="controls">
        {[...new Set(tokens(p.title))].map((t) => (
          <button
            className="btn"
            key={t}
            disabled={!words.has(t)}
            onClick={() => open(words.get(t), false)}
          >
            {t}
          </button>
        ))}
      </div>
      {/^https:\/\//.test(p.url) && (
        <a className="link" href={p.url} target="_blank" rel="noreferrer">
          Open original <ExternalLink />
        </a>
      )}
    </>
  );
}
function GroupTable({ label, groups, metric }) {
  const summary = groups.map(([name, rows]) => ({ name, ...summarize(rows) }));
  const max = Math.max(1, ...summary.map((s) => s.median));
  return (
    <article className="card">
      <h2 className="padded">{label}</h2>
      <div className="scroll">
        <table className="groups">
          <thead>
            <tr>
              <th>Group</th>
              <th>Measured</th>
              <th>Mean</th>
              <th>Median {metric.toLowerCase()}</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((s) => (
              <tr key={s.name}>
                <td>{s.name}</td>
                <td>{s.n}</td>
                <td>{fmt(s.avg, 1)}</td>
                <td>
                  <div className="meter">
                    <i style={{ width: ((s.median || 0) / max) * 100 + "%" }} />
                  </div>
                  {fmt(s.median, 1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
export function Patterns({ rows, metric }) {
  const dated = rows.filter((p) => p.date),
    timed = dated.filter((p) => p.hasTime !== false);
  const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ].map((d, i) => [
    d,
    dated.filter((p) => new Date(p.date).getUTCDay() === (i + 1) % 7),
  ]);
  const hours = Array.from({ length: 6 }, (_, i) => [
    i * 4 + ":00 – " + (i + 1) * 4 + ":00",
    timed.filter((p) => Math.floor(new Date(p.date).getUTCHours() / 4) === i),
  ]);
  const lengths = rows.map((p) => ({ ...p, len: tokens(p.title).length }));
  const bins = [
    [1, 4],
    [5, 8],
    [9, 12],
    [13, 16],
    [17, Infinity],
  ].map(([a, b]) => [
    b === Infinity ? "17+ words" : a + "–" + b + " words",
    lengths.filter((p) => p.len >= a && p.len <= b),
  ]);
  return (
    <>
      <article className="card padded">
        <h2>Publishing patterns</h2>
        <p>
          All times in UTC. Groups use available {metric.toLowerCase()} only.{" "}
          {dated.length} posts have dates and {timed.length} include times.
          Small groups and posts of different ages can distort comparisons.
        </p>
      </article>
      {dated.length > 0 && (
        <GroupTable label="Day of week" groups={days} metric={metric} />
      )}
      {timed.length > 0 && (
        <GroupTable label="Time of day" groups={hours} metric={metric} />
      )}
      <GroupTable
        label="Title or caption length"
        groups={bins}
        metric={metric}
      />
    </>
  );
}
