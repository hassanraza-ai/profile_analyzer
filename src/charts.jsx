import React, { useState, useId, useRef, useLayoutEffect } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  Info,
  Eye,
  ChartNoAxesCombined,
  Heart,
  Clapperboard,
  MessageCircle,
  Files,
} from "lucide-react";
import { summarize, day, dated } from "./stats.js";

export const fmt = (n, d = 0) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: d });
export const compact = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", {
        notation: "compact",
        maximumFractionDigits: n >= 1000000 ? 2 : 1,
      });
export const percent = (x) =>
  x == null ? "—" : (x > 0 ? "+" : "") + fmt(x, 1) + "%";
export const date = (v, year = false) =>
  v == null
    ? "—"
    : new Date(v).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: year ? "numeric" : undefined,
        timeZone: "UTC",
      });
export function Select({ value, onChange, items, icon: Icon, label }) {
  return (
    <label className="select">
      {Icon && <Icon size={16} />}
      {items.find(([v]) => v === value)?.[1]}
      <ChevronDown size={15} />
      <select
        aria-label={label}
        value={value}
        onChange={(e) =>
          onChange(items.find(([v]) => String(v) === e.target.value)[0])
        }
      >
        {items.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}
export function InfoButton({ onClick, label = "How this is calculated" }) {
  return (
    <button
      className="icon info"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Info size={15} />
    </button>
  );
}
function curve(coords) {
  return coords
    .map(([x, y], i) => {
      if (!i) return "M" + x + " " + y;
      const [px, py] = coords[i - 1],
        k = 0.36 * (x - px);
      return (
        "C" + (px + k) + " " + py + "," + (x - k) + " " + y + "," + x + " " + y
      );
    })
    .join(" ");
}
function Spark({ data }) {
  const id = useId(),
    xs = data.map((x) => x ?? 0),
    hi = Math.max(...xs),
    lo = Math.min(...xs);
  if (xs.length < 2 || hi === lo) return null;
  const path = curve(
    xs.map((x, i) => [
      (i * 90) / (xs.length - 1),
      32 - (28 * (x - lo)) / (hi - lo),
    ]),
  );
  return (
    <svg className="spark" viewBox="0 0 92 42" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".23" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={path + "L90 42H0Z"} fill={"url(#" + id + ")"} />
      <path
        d={path}
        stroke="currentColor"
        fill="none"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function Kpis({ rows, previous, metric, video }) {
  const stats = summarize(rows),
    before = summarize(previous),
    likes = ["Likes", "Reactions"].includes(metric);
  const days = [
    ...new Set(rows.filter((p) => p.date).map((p) => p.date.slice(0, 10))),
  ]
    .sort()
    .slice(-18);
  const parts = days.map((d) =>
    summarize(rows.filter((p) => p.date?.startsWith(d))),
  );
  return (
    <section className="kpis">
      {[
        [
          "Total " + metric.toLowerCase(),
          "total",
          likes ? Heart : Eye,
          "var(--plot)",
        ],
        ["Avg. " + metric.toLowerCase(), "avg", ChartNoAxesCombined, "#4384f6"],
        likes
          ? ["Avg. comments", "comments", MessageCircle, "#9163eb"]
          : stats.complete
            ? ["Engagement rate", "rate", Heart, "#925bee"]
            : [
                "Median " + metric.toLowerCase(),
                "median",
                ChartNoAxesCombined,
                "#925bee",
              ],
        [
          video ? "Videos published" : "Posts published",
          "count",
          video ? Clapperboard : Files,
          "#ef8b33",
        ],
      ].map(([label, key, Icon, color]) => {
        const delta =
          before[key] && stats[key] != null
            ? (stats[key] / before[key] - 1) * 100
            : null;
        return (
          <article key={key} className="card kpi" style={{ "--color": color }}>
            <div className="kpiTitle">
              <Icon size={18} />
              {label}
            </div>
            <div className="value" title={fmt(stats[key], 2)}>
              {key === "rate" && stats.rate != null
                ? fmt(stats.rate, 2) + "%"
                : compact(stats[key])}
            </div>
            <div className="comparison">
              {delta != null ? (
                <>
                  <b
                    className={
                      delta === 0 ? "" : delta < 0 ? "negative" : "positive"
                    }
                  >
                    {!delta ? null : delta < 0 ? (
                      <ArrowDownRight size={14} />
                    ) : (
                      <ArrowUpRight size={14} />
                    )}
                    {fmt(Math.abs(delta), 1)}%
                  </b>{" "}
                  vs prev. period
                </>
              ) : key === "rate" ? (
                fmt(stats.complete) + " complete posts"
              ) : key === "count" ? (
                "In selection"
              ) : (
                fmt(stats.n) + " measured posts"
              )}
            </div>
            <Spark data={parts.map((x) => x[key])} />
          </article>
        );
      })}
    </section>
  );
}
export function Trend({ rows, metric, start, end, info }) {
  const [mode, setMode] = useState("auto"),
    [hover, setHover] = useState(null),
    [width, setWidth] = useState(580);
  const ref = useRef();
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const span = Math.ceil((end - start) / day) || 1;
  const step =
    mode === "auto"
      ? span <= 45
        ? 1
        : span <= 210
          ? 7
          : Math.max(30, Math.ceil(span / 60))
      : +mode;
  const options = [
    [1, "Daily"],
    [7, "Weekly"],
    [30, "30 days"],
  ].filter(([s]) => span / s <= 400);
  if (!options.find(([s]) => s === step)) options.push([step, step + " days"]);
  const data = Array.from({ length: Math.ceil(span / step) }, (_, i) => ({
    t: start + i * step * day,
    y: null,
    count: 0,
  }));
  for (const p of rows) {
    if (!p.date || p.views == null) continue;
    const d = data[Math.floor((dated(p) - start) / (step * day))];
    if (d) {
      d.y = (d.y ?? 0) + p.views;
      d.count++;
    }
  }
  const max = Math.max(1, ...data.map((d) => d.y)),
    base = Math.max(1, 10 ** Math.floor(Math.log10(max / 4)));
  const tick =
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(
      (n) => Number.isInteger(n * base) && n * base * 4 >= max,
    ) * base;
  const top = 10,
    bottom = 218,
    left = 49,
    right = width - 17;
  const points = data.map((d, i) => [
    data.length === 1
      ? (left + right) / 2
      : left + (i * (right - left)) / (data.length - 1),
    bottom - ((d.y || 0) / (tick * 4)) * (bottom - top),
  ]);
  const peak = Math.max(...data.map((v) => v.y)),
    path = curve(points),
    active =
      hover != null && data[hover]
        ? hover
        : data.findIndex((d) => d.y === peak);
  const [x, y] = points[active] || [],
    d = data[active];
  const labels = [
    ...new Set(
      Array.from({ length: width > 530 ? 7 : width > 390 ? 5 : 3 }, (_, i) =>
        Math.round(
          (i * (data.length - 1)) / (width > 530 ? 6 : width > 390 ? 4 : 2),
        ),
      ),
    ),
  ];
  return (
    <article className="card chart panel">
      <div className="sectionHead">
        <h2>
          {metric} over time{" "}
          <InfoButton onClick={info} label="About publication dates" />
        </h2>
        <Select
          value={step}
          onChange={(v) => {
            setMode(v);
            setHover(null);
          }}
          items={options}
          label="Chart interval"
        />
      </div>
      <div className="plot" ref={ref}>
        {data.some((d) => d.count) ? (
          <>
            <svg
              width="100%"
              height="256"
              role="img"
              aria-label={metric + " grouped by publication date"}
              tabIndex={0}
              onPointerLeave={() => setHover(null)}
              onPointerMove={(e) =>
                setHover(
                  Math.max(
                    0,
                    Math.min(
                      points.length - 1,
                      Math.round(
                        ((e.clientX -
                          e.currentTarget.getBoundingClientRect().left -
                          left) /
                          (right - left)) *
                          (points.length - 1),
                      ),
                    ),
                  ),
                )
              }
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft")
                  setHover(
                    Math.max(
                      0,
                      Math.min(
                        points.length - 1,
                        active + (e.key === "ArrowRight" ? 1 : -1),
                      ),
                    ),
                  );
              }}
            >
              <defs>
                <linearGradient id="fill" x2="0" y2="1">
                  <stop stopColor="var(--plot)" stopOpacity=".27" />
                  <stop offset="1" stopColor="var(--plot)" stopOpacity=".015" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3, 4].map((i) => (
                <g
                  key={i}
                  transform={
                    "translate(0," + (bottom - ((bottom - top) * i) / 4) + ")"
                  }
                >
                  <text y="4" x="0">
                    {compact(i * tick)}
                  </text>
                  <path
                    d={"M" + left + " 0H" + right}
                    stroke="var(--line)"
                    strokeDasharray={i ? "4 4" : ""}
                  />
                </g>
              ))}
              {labels.map((i) => (
                <text
                  key={i}
                  x={points[i][0]}
                  y="246"
                  textAnchor={i === points.length - 1 ? "end" : "middle"}
                >
                  {date(data[i].t)}
                </text>
              ))}
              <path
                d={path + "V" + bottom + "H" + left + "Z"}
                fill="url(#fill)"
              />
              <path
                d={path}
                fill="none"
                stroke="var(--plot)"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path
                d={"M" + x + " " + top + "V" + bottom}
                stroke="var(--plot)"
                strokeDasharray="4 4"
              />
              <circle
                cx={x}
                cy={y}
                r="5.8"
                stroke="var(--surface)"
                strokeWidth="2.5"
                fill="var(--plot)"
              />
            </svg>
            {d && (
              <div
                className="tip"
                style={{
                  left: x > width - 155 ? Math.max(0, x - 150) : x + 14,
                  top: Math.min(154, Math.max(0, y - 38)),
                }}
              >
                {date(d.t)}
                {step > 1
                  ? " – " + date(Math.min(end, d.t + step * day) - 1)
                  : ""}
                <strong>
                  <i />
                  {d.count
                    ? fmt(d.y) + " " + metric.toLowerCase()
                    : "No observations"}
                </strong>
              </div>
            )}
          </>
        ) : (
          <p className="empty">
            Dated posts with {metric.toLowerCase()} are needed for this chart.
          </p>
        )}
      </div>
    </article>
  );
}
