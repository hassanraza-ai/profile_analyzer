import React, { useEffect, useMemo, useRef, useState } from "react";
import { Appearance } from "./appearance.jsx";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./style.css";
import {
  Palette,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CircleHelp,
  CloudUpload,
  Database,
  Download,
  FileSpreadsheet,
  Files,
  LayoutDashboard,
  ChartColumn,
  Link2,
  Menu,
  Plus,
  TextSearch,
  X,
  LoaderCircle,
  Clock3,
  ArrowLeft,
  Trash2,
} from "lucide-react";
import { sources, profile } from "./profiles.js";
import { range, day, dated, associations, summarize, tokens } from "./stats.js";
import { download, parseCSV } from "./csv.js";
import { Snapshot, Frequency, Distribution } from "./summary.jsx";
import { Account, HistoryBar } from "./account.jsx";
import { startHistory, advanceHistory, toggleHistory } from "./history.js";
import { publicSources, publicReport } from "./public.js";
import { Start, Brand, Logo } from "./start.jsx";
import { date, fmt, Kpis, Trend, Select } from "./charts.jsx";
import {
  TopWords,
  Content,
  Words,
  PostDetail,
  WordDetail,
  Patterns,
  postExport,
  wordExport,
} from "./reports.jsx";

function Avatar({ user }) {
  return <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>;
}
const nav = [
  ["Overview", LayoutDashboard],
  ["Account statistics", ChartColumn],
  ["Content", Files],
  ["Word analysis", TextSearch],
  ["Posting patterns", Clock3],
];
function Sidebar({
  home,
  page,
  go,
  profiles,
  active,
  switchTo,
  add,
  show,
  menu,
  close,
}) {
  return (
    <>
      <button
        className={"shade " + (menu ? "visible" : "")}
        onClick={close}
        aria-label="Close navigation"
      />
      <aside className={menu ? "visible" : ""}>
        <Logo home={home} />
        <nav>
          <small>Analytics</small>
          {nav.map(([name, Icon]) => (
            <button
              key={name}
              disabled={!active.posts.length && name !== "Overview"}
              className={"navitem " + (page === name ? "current" : "")}
              onClick={() => go(name)}
            >
              <Icon />
              {name}
            </button>
          ))}
        </nav>
        <nav className="profiles">
          <div className="sectionHead">
            <small>Profiles</small>
            <button aria-label="Add profile" className="icon" onClick={add}>
              <Plus size={17} />
            </button>
          </div>
          {profiles.map((p, i) => (
            <button
              className={"navitem account " + (active === p ? "selected" : "")}
              key={i}
              title={p.source + " · " + p.platform}
              onClick={() => switchTo(p)}
            >
              <Avatar user={p} />
              <span>{p.name}</span>
              <Brand name={p.platform} />
            </button>
          ))}
        </nav>
        <nav className="foot">
          <button className="navitem" onClick={() => show("appearance")}>
            <Palette />
            Appearance
          </button>
          <button className="navitem" onClick={() => show("sources")}>
            <Database />
            Data sources
          </button>
          <button className="navitem" onClick={() => show("method")}>
            <BookOpen />
            Methodology
          </button>
          <privacy-settings />{" "}
        </nav>
      </aside>
    </>
  );
}
function Modal({ children, close, back }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      aria-label="Report details"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogContent">
        {back && (
          <button className="link back" onClick={back}>
            <ArrowLeft /> Back
          </button>
        )}
        <button className="icon close" aria-label="Close" onClick={close}>
          <X size={19} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
function Import({ link, done }) {
  let hint;
  try {
    hint = profile(link);
  } catch {}
  const [name, setName] = useState(hint?.id || ""),
    [platform, setPlatform] = useState(hint?.platform || "X"),
    [error, setError] = useState("");
  async function load(file) {
    if (!file) return;
    try {
      if (file.size > 8000000) throw Error("Choose a CSV smaller than 8 MB.");
      const report = parseCSV(await file.text());
      done({
        ...report,
        name: name.trim() || file.name.replace(/\.csv$/i, ""),
        platform,
        source: "CSV",
        handle: "",
      });
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      <h2>Import CSV</h2>
      <p>
        One row per post. Required columns are <b>title</b> or <b>caption</b>{" "}
        and <b>views</b>, <b>impressions</b>, <b>reactions</b> or <b>likes</b>.
        Add date, likes and comments for more detail.
      </p>
      <div className="controls">
        <input
          className="field"
          aria-label="Profile name"
          placeholder="Profile name"
          value={name}
          maxLength="80"
          onChange={(e) => setName(e.target.value)}
        />
        <Select
          label="Platform"
          value={platform}
          items={Object.keys(sources).map((s) => [s, s])}
          onChange={setPlatform}
        />
      </div>
      <label className="upload">
        <FileSpreadsheet size={28} /> Choose or drop a CSV file
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            load(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>
      {error && (
        <p className="negative" role="alert">
          {error}
        </p>
      )}
      <button
        className="link"
        onClick={() =>
          download("profile-template", [
            {
              title: "Example post",
              date: "2026-01-01",
              views: 1200,
              likes: 32,
              comments: 9,
            },
          ])
        }
      >
        <Download />
        Download template
      </button>
      <p>
        Use YYYY-MM-DD or ISO timestamps. Dates with slashes use MM/DD/YYYY. Up
        to 5,000 posts. Files are processed in this tab and cleared on refresh.
      </p>
    </>
  );
}
function Method() {
  return (
    <>
      <h2>Methodology</h2>
      <h3>Coverage and timing</h3>
      <p>
        The overview sums current counts by publication date in UTC. The chart
        shows lifetime performance of posts published in each interval, not
        views earned that day. An empty interval sits at zero. Sparklines show
        the last 18 publishing dates. Date windows end on the latest dated post
        and include that date. Deltas compare against the preceding window of
        equal length. Missing posts or truncated histories can bias comparisons.
      </p>
      <h3>Metrics</h3>
      <p>
        Average = total divided by measured posts. Engagement = 100 × (total
        likes + comments) / total views or impressions, using only posts with
        all three counts. Blanks are unavailable, zeros are measurements.
        Quartiles use linear interpolation. For reports based on likes or
        reactions, average replies replaces engagement.
      </p>
      <h3>Words and phrases</h3>
      <p>
        We normalize Unicode, lowercase, remove URLs and split into
        letter/number tokens, preserving internal apostrophes. Two-word phrases
        use adjacent tokens. Each post counts once per term. Empty captions and
        missing outcomes are excluded. The overview ranks words with at least
        three posts per group and hides common English words. The full table
        includes every observed term.
      </p>
      <h3>Estimated lift</h3>
      <p>
        Compute ln(1 + count) for each post, then subtract the mean log count
        without a word from the mean with it. Lift = 100 × (exp(difference) −
        1). This reduces the influence of viral posts and handles zeros.
        Arithmetic means can give different rankings.
      </p>
      <h3>Uncertainty</h3>
      <p>
        With at least 10 posts per group and nonzero combined standard error, we
        use a two-sided Welch t-test on log counts, transform its 95% interval
        back to lift and apply Benjamini–Hochberg to eligible tests within the
        period, separately for words and phrases. Search and sorting do not
        reset the adjustment. Intervals are unadjusted. A dash means no
        estimate. Within-month lift uses the mean of the log differences across
        months containing both groups, weighted by (with × without) / (with +
        without), then converted to percent. It is a descriptive sensitivity
        check.
      </p>
      <p>
        These are exploratory associations. The tests assume independent posts,
        which a series or shared audience may violate. Co-occurring words,
        topic, promotion, post age, format and audience growth can drive the
        differences. A word’s past performance does not predict the effect of
        adding it to another post.
      </p>
    </>
  );
}
function protect() {
  document.documentElement.setAttribute("data-private-analysis", "");
  document.dispatchEvent(new Event("private-analysis"));
}
const staticMode = import.meta.env.MODE === "pages";
const blank = { posts: [], metric: "Views", name: "", platform: "X" };
function App() {
  const [profiles, setProfiles] = useState([]),
    [active, setActive] = useState(blank),
    [page, setPage] = useState("Overview"),
    [days, setDays] = useState(30),
    [stack, setStack] = useState([]),
    [menu, setMenu] = useState(false),
    [link, setLink] = useState(""),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [progress, setProgress] = useState(""),
    [configured, setConfigured] = useState(null),
    [pairs, setPairs] = useState(false);
  const input = useRef(),
    request = useRef();
  const { metric, posts, platform, source } = active;

  const times = useMemo(() => posts.filter((p) => p.date).map(dated), [posts]);
  const end =
      (Math.floor(
        (times.length ? times.reduce((a, b) => Math.max(a, b)) : Date.now()) /
          day,
      ) +
        1) *
      day,
    start = days
      ? end - days * day
      : Math.floor(times.reduce((a, b) => Math.min(a, b), end - day) / day) *
        day;
  const rows = useMemo(() => range(posts, days, end), [posts, days, end]);
  const previous = days ? range(posts, days, end - days * day) : [];
  const words = useMemo(() => associations(rows), [rows]);
  const phrases = useMemo(
    () => (pairs && page === "Word analysis" ? associations(rows, true) : []),
    [rows, pairs, page],
  );
  const s = summarize(rows),
    modal = stack.at(-1);
  useEffect(() => {
    if (staticMode) return;
    fetch("/api/sources")
      .then((r) => r.json())
      .then(setConfigured)
      .catch(() => setConfigured(null));
  }, []);
  function show(type, props = {}) {
    if (type === "import") protect();
    setMenu(false);
    setStack((old) => [...old, { type, ...props }]);
  }
  function close() {
    setStack([]);
  }
  function go(name) {
    setPage(name);
    setMenu(false);
    setPairs(false);
    close();
    window.scrollTo(0, 0);
  }
  function cancel() {
    request.current?.abort();
    setProgress("");
    setPending(false);
    setError("");
  }
  function switchTo(p) {
    cancel();
    setActive(p);
    setDays(0);
    setLink("");
    go("Overview");
  }
  function add() {
    setMenu(false);
    close();
    input.current.focus();
    input.current.select();
  }
  function done(report) {
    const p = startHistory(report);
    setProfiles((old) => [
      p,
      ...old.filter(
        (x) =>
          !["API", "Public"].includes(p.source) ||
          x.source !== p.source ||
          x.kind !== p.kind ||
          x.platform !== p.platform ||
          x.handle.toLowerCase() !== p.handle.toLowerCase(),
      ),
    ]);
    switchTo(p);
  }
  function replaceActive(next) {
    setProfiles((list) => list.map((p) => (p === active ? next : p)));
    setActive((previous) => (previous === active ? next : previous));
  }
  // A scan belongs to the visible report. Leaving it stops in-flight work
  // without dropping the last successful cursor. Returning resumes it.
  useEffect(() => {
    const scan = active.scan;
    if (pending || !scan?.queue.length || scan.paused) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const next = await advanceHistory(active, controller.signal);
          if (!controller.signal.aborted) replaceActive(next);
        } catch (e) {
          if (controller.signal.aborted) return;
          replaceActive(toggleHistory(active));
          setError(
            "Collection paused. Existing posts are still available. " +
              e.message,
          );
        }
      },
      Math.max(0, scan.nextAt - Date.now()),
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, pending]);
  async function analyze(e, address = link.trim(), retry = false) {
    e?.preventDefault();
    if (!address) {
      setError("Paste a social profile link to begin.");
      input.current.focus();
      return;
    }
    cancel();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    try {
      const target = profile(address);
      close();
      protect();
      let data;
      if (
        !staticMode &&
        configured?.includes(target.platform) &&
        target.kind !== "in"
      ) {
        try {
          const res = await fetch("/api/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: address }),
            signal: controller.signal,
          });
          if (res.ok) data = await res.json();
        } catch {
          if (controller.signal.aborted) return;
        }
      }
      if (!data)
        data = await publicReport(target, controller.signal, (message) => {
          if (!controller.signal.aborted) setProgress(message);
        });
      if (
        retry &&
        active.posts.length &&
        (!data.posts.length ||
          (active.posts.some((p) => p.views != null) &&
            (!data.posts.some((p) => p.views != null) ||
              (active.metric === "Views" && data.metric !== "Views"))))
      ) {
        setError(
          "The timeline is still unavailable. Your previous report is unchanged. " +
            (data.issues || []).join(" "),
        );
        return;
      }
      if (!controller.signal.aborted) done(data);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e.name === "TypeError" || e.name === "TimeoutError"
            ? "Public lookup unavailable. Check the link or retry later."
            : e.message,
        );
    } finally {
      if (request.current === controller) setPending(false);
    }
  }
  const info = () => show("method"),
    open = (p) => show("post", { p }),
    openWord = (w, pairs) => show("word", { w, pairs, rows });
  const context = {
    rows,
    metric,

    go,
    open,
    source: source + " · " + platform + " · " + active.name,
  };
  const dates = [
    [30, "Last 30 days"],
    [90, "Last 90 days"],
    [365, "Last 365 days"],
    [0, "All time"],
  ];
  const form = (
    <form onSubmit={(e) => analyze(e)}>
      <label className="url">
        <Link2 size={19} />
        <input
          ref={input}
          aria-label="Profile URL"
          placeholder={
            active === blank
              ? "Paste an X or LinkedIn profile URL"
              : "X or LinkedIn profile URL"
          }
          autoCapitalize="none"
          spellCheck="false"
          enterKeyHint="go"
          autoComplete="off"
          maxLength={1000}
          value={link}
          onChange={(e) => {
            cancel();
            setLink(e.target.value);
          }}
        />
      </label>
      <button className="btn primary" disabled={pending}>
        {pending ? (
          <>
            <LoaderCircle className="spin" size={17} />
            Analyzing
          </>
        ) : (
          <>
            Analyze <ArrowRight size={17} />
          </>
        )}
      </button>
    </form>
  );
  const tools = (
    <>
      {" "}
      <button
        aria-label="Import CSV"
        className="btn import"
        onClick={() => show("import")}
      >
        <CloudUpload size={18} />
        <span>Import CSV</span>
      </button>
      <button
        className="icon palette"
        title="Appearance"
        aria-label="Theme and colors"
        onClick={() => show("appearance")}
      >
        <Palette size={21} />
      </button>
      <button
        className="icon help"
        aria-label="Help"
        onClick={() => show("help")}
      >
        <CircleHelp size={21} />
      </button>
    </>
  );
  const notices = (
    <>
      {" "}
      {pending && (
        <div role="status" className="notice busy">
          <span>
            {progress || "Reading public data… This can take up to a minute."}
          </span>
          <button className="link" onClick={cancel}>
            Cancel
          </button>
        </div>
      )}
      {error && (
        <div className="notice" role="alert">
          <span>{error}</span>
          <button className="link" onClick={() => show("sources")}>
            Data sources
          </button>
          <button
            className="icon"
            onClick={() => setError("")}
            aria-label="Dismiss"
          >
            <X size={17} />
          </button>
        </div>
      )}
    </>
  );
  return (
    <>
      {active === blank ? (
        <Start
          {...{ form, tools, notices, show, pending, switchTo }}
          focus={add}
          recent={profiles}
          run={(url) => {
            setLink(url);
            analyze(null, url);
          }}
        />
      ) : (
        <>
          <Sidebar
            home={() => switchTo(blank)}
            {...{ page, go, profiles, active, switchTo, add, show, menu }}
            close={() => setMenu(false)}
          />
          <main>
            <header>
              <button
                className="icon hamburger"
                aria-label="Navigation"
                onClick={() => setMenu(true)}
              >
                <Menu />
              </button>
              {form}
              {tools}
            </header>
            <div className="workspace">
              {notices}
              <div className="profileHead">
                <Avatar user={active} />
                <div className="identity">
                  <div>
                    <h1>{active.name}</h1>
                    <button
                      onClick={() => show("about")}
                      className={"badge " + source}
                    >
                      {source === "Public"
                        ? "Public snapshot"
                        : source === "API"
                          ? "API snapshot"
                          : "CSV import"}
                    </button>
                  </div>
                  <div className="meta">
                    <Brand name={platform} />
                    {platform === "X" ? "Twitter" : platform}
                    {active.handle && (
                      <>
                        <i />
                        {platform === "X"
                          ? "@"
                          : active.kind === "in"
                            ? "in/"
                            : "company/"}
                        {active.handle}
                      </>
                    )}
                  </div>
                </div>
                <div className="actions">
                  {!!times.length && (
                    <Select
                      label="Date range"
                      icon={CalendarDays}
                      items={dates}
                      value={days}
                      onChange={setDays}
                    />
                  )}
                  {posts.length > 0 && page === "Overview" && (
                    <button
                      className="btn"
                      onClick={() => go("Account statistics")}
                    >
                      <ChartColumn size={16} />
                      Statistics
                    </button>
                  )}
                  <button
                    className="btn"
                    disabled={!rows.length && source !== "Public"}
                    onClick={() =>
                      rows.length
                        ? show("export")
                        : download("profile-summary", [
                            {
                              platform,
                              name: active.name,
                              url: active.url,
                              source: active.via,
                              retrieved: active.retrieved,
                              ...active.stats,
                            },
                          ])
                    }
                  >
                    <Download size={16} /> Export
                  </button>
                </div>
              </div>
              <div
                className="sections"
                key={profiles.indexOf(active) + "-" + days + "-" + page}
              >
                {active.scan && (
                  <HistoryBar
                    report={active}
                    toggle={() => replaceActive(toggleHistory(active))}
                    pending={pending}
                  />
                )}
                {source === "Public" &&
                  (page === "Overview" || !posts.length) && (
                    <Snapshot
                      retry={() => analyze(null, active.url, true)}
                      pending={pending}
                      report={active}
                      about={() => show("about")}
                    />
                  )}
                {posts.length > 0 && (
                  <div className="coverage">
                    {fmt(rows.length)} of {fmt(posts.length)} posts · {s.n} with{" "}
                    {metric.toLowerCase()}
                    {!["Likes", "Reactions"].includes(metric) &&
                      s.complete > 0 && (
                        <> · {s.complete} with complete engagement data</>
                      )}{" "}
                    {times.length > 0 && <> · Through {date(end - 1, true)}</>}
                    <button className="link" onClick={() => show("about")}>
                      Details
                    </button>
                  </div>
                )}
                {!s.n &&
                  rows.length > 0 &&
                  ["Overview", "Word analysis"].includes(page) && (
                    <Frequency rows={rows} />
                  )}
                {page === "Overview" && rows.length > 0 && (
                  <>
                    {" "}
                    {s.n > 0 && (
                      <>
                        <Kpis {...context} previous={previous} />
                        <div className="visuals">
                          {rows.filter((p) => p.date && p.views != null)
                            .length >= 2 ? (
                            <Trend
                              {...context}
                              start={start}
                              end={end}
                              info={info}
                            />
                          ) : (
                            <Distribution {...context} />
                          )}
                          <TopWords
                            {...{ words, metric, go, info }}
                            open={openWord}
                          />
                        </div>
                      </>
                    )}
                    <Content {...context} short />
                  </>
                )}
                {page === "Account statistics" && <Account {...context} />}
                {page === "Content" && posts.length > 0 && (
                  <Content {...context} />
                )}
                {page === "Word analysis" && s.n > 0 && (
                  <Words
                    {...context}
                    words={pairs ? phrases : words}
                    {...{ pairs, setPairs, info }}
                    open={openWord}
                  />
                )}
                {page === "Posting patterns" && posts.length > 0 && (
                  <Patterns {...context} />
                )}
              </div>
              <footer>
                {source === "Public"
                  ? "Public snapshot · " +
                    new Date(active.retrieved).toUTCString()
                  : "Current " +
                    metric.toLowerCase() +
                    " grouped by publish date · UTC"}
                <button className="link" onClick={info}>
                  Methodology
                </button>
              </footer>
            </div>
          </main>
        </>
      )}
      {modal && (
        <Modal
          key={stack.length}
          close={close}
          back={stack.length > 1 ? () => setStack(stack.slice(0, -1)) : null}
        >
          {modal.type === "import" && <Import link={link} done={done} />}
          {modal.type === "appearance" && <Appearance close={close} />}
          {modal.type === "method" && <Method />}
          {modal.type === "word" && (
            <WordDetail {...modal} {...{ metric, open }} />
          )}
          {modal.type === "post" && (
            <PostDetail
              {...modal}
              metric={metric}
              words={new Map(words.map((w) => [w.term, w]))}
              open={openWord}
            />
          )}
          {modal.type === "about" && (
            <>
              <h2>About this report</h2>
              <p>
                {active.name} · {platform} · {source}
              </p>
              <p>
                {source === "Public"
                  ? publicSources[platform] +
                    " Source: " +
                    active.via +
                    ". Snapshots may be cached or incomplete. Retrieved " +
                    new Date(active.retrieved).toUTCString()
                  : source === "API"
                    ? sources[platform][1] +
                      " Retrieved " +
                      new Date(active.retrieved).toUTCString()
                    : "Local CSV. " + active.skipped + " total rows skipped."}
              </p>
              <p>
                {rows.length} posts in selection. {s.n} with{" "}
                {metric.toLowerCase()},{" "}
                {
                  rows.filter((p) => p.views != null && tokens(p.title).length)
                    .length
                }{" "}
                with usable text and counts. {posts.length - times.length}{" "}
                undated posts are shown only in All time. Profiles are kept in
                memory until you refresh.
              </p>
              <button
                className="btn"
                onClick={() => {
                  setProfiles(profiles.filter((p) => p !== active));
                  switchTo(profiles.find((p) => p !== active) || blank);
                }}
              >
                <Trash2 size={16} />
                Remove report
              </button>
            </>
          )}
          {modal.type === "export" && (
            <>
              <h2>Export report</h2>
              <p>
                {active.name} · {source} · {fmt(rows.length)} posts · {metric}
              </p>
              <button
                className="row"
                onClick={() => postExport(rows, metric, context.source)}
              >
                Content and metrics <Download />
              </button>
              {[false, true].map((pair) => (
                <button
                  key={String(pair)}
                  className="row"
                  disabled={
                    pair
                      ? !rows.some(
                          (p) => p.views != null && tokens(p.title).length >= 2,
                        )
                      : !words.length
                  }
                  onClick={() =>
                    wordExport(
                      pair ? associations(rows, true) : words,
                      metric,
                      context.source,
                      pair,
                    )
                  }
                >
                  {pair ? "Two-word phrases" : "Word analysis"} <Download />
                </button>
              ))}
              <p>
                Each download is a CSV for the selected period. Lift and
                interval bounds are percentages.
              </p>
            </>
          )}
          {modal.type === "help" && (
            <>
              <h2>Analyze a profile</h2>
              <p>
                Paste an X or LinkedIn profile URL and choose Analyze. LinkedIn
                personal profiles and company pages are supported. Public access
                varies by account. You can also import a post-level CSV.
              </p>
              <button
                className="btn primary"
                onClick={() => {
                  setLink("https://x.com/NASA");
                  add();
                }}
              >
                Try a public X link <ArrowRight size={16} />
              </button>
              <h3>Explore your data</h3>
              <p>
                Leave the report open to collect older posts automatically. You
                can pause, resume or export at any time. Account statistics
                shows distributions and monthly or yearly totals. Choose a date
                range, select a word to inspect both groups, or select a post to
                explore its title. Export any selection as CSV. Save your work
                before refreshing.
              </p>
              <button className="row" onClick={() => show("sources")}>
                Supported platforms <ArrowRight />
              </button>
              <button className="row" onClick={info}>
                How the numbers work <ArrowRight />
              </button>
            </>
          )}
          {modal.type === "sources" && (
            <>
              <h2>Data sources</h2>
              <p>
                Paste a public profile URL. Your browser sends the canonical
                profile address or handle to public data providers. Jina Reader
                retrieves public pages, including Teapawt for X timelines.
                Automatic collection follows public page links and sends page
                cursors. It also checks public LinkedIn activity, author
                articles and X media and replies. When the timeline is
                unavailable, the browser requests recent posts directly from
                Teapawt and sends their public post IDs and handle to FxTwitter
                or VxTwitter for counts. FxTwitter also supplies X account
                totals. Microlink can provide LinkedIn and X metadata. These
                providers can receive your IP address and may cache results.
              </p>
              <p>
                Profiles may expose only a subset of posts or a summary. No
                hidden metrics are estimated. Local CSV imports stay in this
                browser.
              </p>
              {Object.entries(publicSources).map(([name, desc]) => (
                <div className="source" key={name}>
                  <strong>
                    <Brand name={name} />
                    {name}
                  </strong>
                  <small>
                    {configured?.includes(name)
                      ? "Server connected"
                      : "Public lookup"}
                  </small>
                  <p>{desc}</p>
                </div>
              ))}
              <button className="btn" onClick={() => show("import")}>
                Import CSV
              </button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
