import React, { useState, useMemo } from "react";
import {
  Pause,
  Play,
  CheckCircle2,
  LoaderCircle,
  AlertCircle,
  Download,
} from "lucide-react";
import { date, fmt, Select } from "./charts.jsx";
import { accountStats } from "./stats.js";
import { download } from "./csv.js";

export function HistoryBar({ report, toggle, pending }) {
  const { scan, posts, metric } = report;
  if (!scan) return null;
  const running = scan.queue.length > 0 && !scan.paused;
  const stopped =
    !running &&
    (scan.paused || scan.failed.length > 0 || scan.deferred?.length > 0);
  const Icon = running ? LoaderCircle : stopped ? AlertCircle : CheckCircle2;
  const n = posts.filter((p) => p.views != null).length;
  const earliest = posts.reduce(
    (min, p) => (p.date && (!min || p.date < min) ? p.date : min),
    null,
  );
  const label = scan.paused
    ? "Paused"
    : running
      ? scan.waiting
        ? "Waiting to retry"
        : "Collecting public history"
      : stopped
        ? scan.failed.length
          ? "Some pages failed"
          : "No more matching posts found"
        : "End of accessible history";
  const why = scan.waiting || scan.error;
  return (
    <section className="history card">
      <div className="sectionHead">
        <div>
          <h2 aria-live="polite">
            <Icon size={18} className={running ? "spin" : ""} />
            {label}
          </h2>
          <p className="historyNumbers">
            <strong>{fmt(posts.length)} unique posts</strong> · {fmt(n)} with{" "}
            {metric.toLowerCase()} · {fmt(scan.pages)}{" "}
            {scan.pages === 1 ? "page" : "pages"}
            {earliest && <> · Since {date(earliest, true)}</>}
            {report.stats?.["Lifetime posts"] > posts.length && (
              <>
                {" "}
                · {fmt(report.stats["Lifetime posts"])} lifetime posts reported
                by X
              </>
            )}
          </p>
        </div>
        {(running || stopped) && (
          <button className="btn" disabled={pending} onClick={toggle}>
            {running ? <Pause size={14} /> : <Play size={14} />}
            {running
              ? "Pause"
              : scan.paused
                ? "Resume"
                : scan.failed.length
                  ? "Retry pages"
                  : "Check further"}
          </button>
        )}
      </div>
      <p>
        {running && !scan.waiting
          ? "Checking " +
            scan.queue[0].label +
            ". Keep this report open. Statistics update automatically."
          : scan.paused
            ? "Your current results are available. Resume to keep collecting."
            : !scan.waiting
              ? "The platform may have other posts outside this public feed."
              : ""}
        {why && (
          <>
            {" "}
            {why}.
            {scan.waiting && running
              ? " The next attempt is scheduled for " +
                new Date(scan.nextAt).toLocaleTimeString() +
                "."
              : ""}
          </>
        )}
      </p>
      {!!(scan.notes.length || scan.duplicates) && (
        <details open={!running && scan.notes.length > 0}>
          <summary>Collection details</summary>
          <p>
            {fmt(scan.duplicates)} duplicate entries merged.{" "}
            {scan.notes.join(" ")}
          </p>
        </details>
      )}
    </section>
  );
}

const fields = [
  ["Measured posts", "n"],
  ["Total", "total"],
  ["Mean", "mean"],
  ["Standard deviation", "deviation"],
  ["Minimum", "min"],
  ["10th percentile", "p10"],
  ["25th percentile", "q1"],
  ["Median", "median"],
  ["75th percentile", "q3"],
  ["90th percentile", "p90"],
  ["95th percentile", "p95"],
  ["Maximum", "max"],
];
export function Account({ rows, metric, source }) {
  const summary = useMemo(() => accountStats(rows, metric), [rows, metric]);
  const [period, setPeriod] = useState("monthly");
  const main = summary.measures[0];
  const periods = summary[period];
  function save() {
    const flat = ({ peakShare, peakSize, ...values }) => ({
      source,
      ...values,
      top_decile_posts: peakSize,
      top_decile_share_pct: peakShare,
    });
    const total = summary.measures.map(({ name, ...s }) =>
      flat({ period: "Selection", posts: rows.length, metric: name, ...s }),
    );
    download("account-statistics", [
      ...total,
      ...periods.map((p) => flat({ metric, ...p })),
    ]);
  }
  return (
    <>
      <section className="card padded accountIntro">
        <div className="sectionHead">
          <h2>Account statistics</h2>
          <button className="btn" onClick={save}>
            <Download size={14} />
            Download statistics
          </button>
        </div>
        <p>
          {fmt(rows.length)} posts in selection.{" "}
          {summary.dated ? (
            <>
              Publication dates span {date(summary.start, true)} to{" "}
              {date(summary.end, true)}.
            </>
          ) : (
            "No publication dates were available."
          )}
        </p>
        <div className="totals">
          {[
            ["Active days", summary.dated ? fmt(summary.days) : "—"],
            [
              "Posts per week",
              summary.span >= 7 ? fmt(summary.weekly, 2) : "—",
            ],
            ["Posts without dates", fmt(rows.length - summary.dated)],
            ["Missing " + metric.toLowerCase(), fmt(rows.length - main.n)],
          ].map(([name, value]) => (
            <div key={name}>
              <small>{name}</small>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        {main.peakShare != null && (
          <div className="concentration">
            <b>Top 10% of posts</b>
            <div className="concentrationBar">
              <i style={{ width: main.peakShare + "%" }} />
            </div>
            <p>
              The {fmt(main.peakSize)} highest-ranked{" "}
              {main.peakSize === 1 ? "post accounts" : "posts account"} for{" "}
              <strong>{fmt(main.peakShare, 1)}%</strong> of observed{" "}
              {metric.toLowerCase()}. The group size rounds up to a whole post.
            </p>
          </div>
        )}
      </section>
      <article className="card">
        <h2 className="padded">Performance distribution</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Statistic</th>
                {summary.measures.map((m) => (
                  <th key={m.name}>{m.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {fields.map(([name, key]) => (
                <tr key={name}>
                  <td>{name}</td>
                  {summary.measures.map((m) => (
                    <td key={m.name}>{fmt(m[key], 2)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="padded">
          Each column excludes missing counts and includes reported zeros.
          Standard deviation describes the measured posts. Weekly frequency uses
          dated posts across the observed calendar span, including inactive
          days.
        </p>
      </article>
      {!!periods.length && (
        <article className="card">
          <div className="sectionHead padded">
            <h2>{metric} by publication period</h2>
            <Select
              label="Period"
              items={[
                ["monthly", "Monthly"],
                ["yearly", "Yearly"],
              ]}
              value={period}
              onChange={setPeriod}
            />
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Period (UTC)",
                    "Posts",
                    "Measured",
                    "Total",
                    "Mean",
                    "Median",
                    "90th percentile",
                    "Highest",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => (
                  <tr key={p.period}>
                    <td>{p.period}</td>
                    {[
                      "posts",
                      "n",
                      "total",
                      "mean",
                      "median",
                      "p90",
                      "max",
                    ].map((k) => (
                      <td key={k}>{fmt(p[k], 1)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="padded">
            Totals use the current counts on posts published in that period.
            Recent posts have had less time to accumulate engagement. Only
            periods with dated posts are shown.
          </p>
        </article>
      )}
    </>
  );
}
