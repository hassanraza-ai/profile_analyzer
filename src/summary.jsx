import React from "react";
import { tokens, terms, common } from "./stats.js";
import { fmt } from "./charts.jsx";
import { ExternalLink, RefreshCw } from "lucide-react";
export function Snapshot({ report: r, about, pending, loadPosts, retry }) {
  const stats = Object.entries(r.stats).filter(([, v]) => v != null);
  const measured = r.posts.filter((p) => p.views != null).length;
  return (
    <section className="card padded snapshot">
      <div className="sectionHead">
        <h2>
          {measured
            ? "Public sample"
            : r.posts.length
              ? "Public captions"
              : "Profile summary"}
        </h2>
        <a className="link" target="_blank" rel="noreferrer" href={r.url}>
          View profile <ExternalLink />
        </a>
      </div>
      {stats.length > 0 && (
        <div className="totals">
          {stats.map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{typeof value === "number" ? fmt(value) : value}</strong>
            </div>
          ))}
        </div>
      )}
      {r.bio && (
        <p className="bio">
          {r.bio.slice(0, 420)}
          {r.bio.length > 420 ? "…" : ""}
        </p>
      )}
      <p>
        {!r.posts.length
          ? r.platform === "X"
            ? "Only the profile details were available. No posts were returned, so there are no view counts to analyze."
            : "No individual posts were available. Performance comparisons require posts with public counts."
          : !measured
            ? "The public page provides text without performance counts. Word frequencies are available below."
            : "Only publicly visible posts are included. " +
              (r.platform === "LinkedIn"
                ? "Article headlines and post text are compared using reactions. Impressions are unavailable."
                : r.archive
                  ? (r.includesReplies
                      ? "Includes the account’s recent replies. "
                      : "Excludes the replies feed. ") +
                    "Dates come from post IDs. Blank counts are unknown."
                  : r.recent
                    ? "The main timeline was unavailable. This smaller sample uses " +
                      r.metric.toLowerCase() +
                      " from individual posts. " +
                      (r.metric === "Likes"
                        ? "View counts were unavailable. "
                        : "") +
                      "Counts may be cached."
                    : r.platform === "YouTube"
                      ? "View counts are rounded. Relative ages are excluded from date analysis."
                      : r.platform === "X"
                        ? "The feed can include pinned and popular posts. Publication times are derived from post IDs when needed."
                        : "")}{" "}
        <button className="link inline" onClick={about}>
          {r.via} · Details
        </button>
      </p>
      {r.platform === "X" && (r.issues?.length > 0 || !measured) && (
        <div className="recovery">
          {!!r.issues?.length && (
            <details open={!measured}>
              <summary>Why is this report limited?</summary>
              <p>{r.issues.join(" ")}</p>
            </details>
          )}
          <button
            type="button"
            className="btn"
            onClick={retry}
            disabled={pending}
          >
            <RefreshCw size={15} />
            Retry timeline
          </button>
        </div>
      )}
      {r.archive &&
        r.posts.length < 500 &&
        (r.cursor || !r.includesReplies) && (
          <div className="controls archiveActions">
            {r.cursor && (
              <button
                className="btn"
                disabled={pending}
                onClick={() => loadPosts(false)}
              >
                Load older posts
              </button>
            )}
            {!r.includesReplies && (
              <button
                className="btn"
                disabled={pending}
                onClick={() => loadPosts(true)}
              >
                Include recent replies
              </button>
            )}
          </div>
        )}
    </section>
  );
}
export function Frequency({ rows }) {
  const counts = new Map();
  let size = 0;
  for (const p of rows) {
    size += tokens(p.title).length;
    for (const word of terms(p.title))
      if (!common.has(word)) counts.set(word, 1 + (counts.get(word) || 0));
  }
  const list = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 20);
  return (
    <div className="card padded">
      <h2>Word frequency</h2>
      <p>
        {fmt(rows.length)} posts · {fmt(size / rows.length, 1)} words per post.
        Counts show posts containing each word, excluding common English words.
      </p>
      <div className="controls">
        {list.map(([w, n]) => (
          <span key={w} className="badge">
            {w} · {n}
          </span>
        ))}
      </div>
    </div>
  );
}
export function Distribution({ rows, metric, open }) {
  const top = rows
    .filter((p) => p.views != null)
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);
  return (
    <article className="card panel topwords">
      <h2>{metric} by post</h2>
      <p>Highest counts in this sample</p>
      <div className="bars ranked">
        {top.map((p) => (
          <button key={p.id} onClick={() => open(p)}>
            <span>{p.title}</span>
            <div>
              <i
                style={{ width: (100 * p.views) / (top[0].views || 1) + "%" }}
              />
            </div>
            <b>{fmt(p.views)}</b>
          </button>
        ))}
      </div>
    </article>
  );
}
