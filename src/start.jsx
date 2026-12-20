import React from "react";
import { ArrowUpRight, History } from "lucide-react";

export function Brand({ name }) {
  if (name === "LinkedIn")
    return (
      <span className="linkedin" aria-label="LinkedIn">
        in
      </span>
    );
  return (
    <svg viewBox="0 0 24 24" width="16" aria-label="X" fill="currentColor">
      <path d="M18.8 2h3.4l-7.5 8.6L23.5 22h-6.9l-5.4-7-6.1 7H1.7l7.9-9.1L1 2h7.1l4.8 6.4ZM17.7 20h1.9L7.1 3.9H5z" />
    </svg>
  );
}
export function Logo({ home }) {
  return (
    <button className="logo" onClick={home}>
      <span className="logoMark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      Profile Analyzer
    </button>
  );
}

const profiles = [
  ["X", "NASA", "https://x.com/NASA"],
  ["LinkedIn", "Satya Nadella", "https://www.linkedin.com/in/satyanadella/"],
  ["LinkedIn", "OpenAI", "https://www.linkedin.com/company/openai/"],
];
function Signals() {
  return (
    <div className="signals" aria-hidden="true">
      <svg className="lines" viewBox="0 0 900 156" width="900" fill="none">
        <defs>
          <pattern
            id="grid"
            width="17"
            height="17"
            patternUnits="userSpaceOnUse"
          >
            <circle
              cx="1.5"
              cy="1.5"
              r="1.15"
              fill="var(--muted)"
              opacity=".38"
            />
          </pattern>
          <linearGradient id="wave" x2="1" y2="0">
            <stop stopColor="var(--plot)" />
            <stop offset=".43" stopColor="var(--plot)" />
            <stop offset=".57" stopColor="#428bf2" />
            <stop offset="1" stopColor="#428bf2" />
          </linearGradient>
        </defs>
        <rect x="0" width="900" height="156" fill="url(#grid)" />
        <g stroke="url(#wave)" strokeWidth="2">
          <path d="M0 93 C66 96 64 62 112 64 S163 110 207 108 S253 42 296 43 S347 97 383 86 L518 75 C543 66 562 34 594 34 S638 94 680 95 S730 51 772 53 S860 113 900 69" />
          <path
            opacity=".32"
            d="M0 52 C40 58 72 107 119 105 S188 50 220 53 S285 101 327 96 S401 63 454 82 S541 97 581 81 S645 38 690 48 S749 97 783 94 S847 58 900 72"
          />
        </g>
        {[
          [207, 108],
          [296, 43],
          [594, 34],
          [680, 95],
        ].map(([x, y]) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r="4.7"
            stroke={x < 450 ? "var(--plot)" : "#428bf2"}
            strokeWidth="2.2"
            fill="var(--surface)"
          />
        ))}
      </svg>
      <div className="signalX">
        <Brand name="X" />
      </div>
      <div className="signalLi">
        <Brand name="LinkedIn" />
      </div>
    </div>
  );
}

export function Start({
  form,
  notices,
  tools,
  show,
  run,
  pending,
  focus,
  recent,
  switchTo,
}) {
  return (
    <main className="start">
      <header>
        <Logo home={focus} />
        {tools}
      </header>
      <div className="startBody">
        <Signals />
        <h1>What makes a post perform?</h1>
        <p>
          Analyze a public X (Twitter) or LinkedIn profile. Explore wording,
          timing and performance across every post we can retrieve.
        </p>
        <div className="lookup">
          {form}
          {notices}
        </div>
        <div className="examples">
          <span>Try a live example</span>
          <div>
            {profiles.map(([platform, name, url]) => (
              <button
                className="btn"
                disabled={pending}
                key={url}
                onClick={() => run(url)}
              >
                <Brand name={platform} />
                {name}
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        </div>
        {recent.length > 0 && (
          <div className="recent">
            <h2>
              <History size={16} />
              Reports in this tab
            </h2>
            {recent.map((p, i) => (
              <button className="row" key={i} onClick={() => switchTo(p)}>
                <Brand name={p.platform} />
                <span>{p.name}</span>
                <small>{p.posts.length} posts</small>
                <ArrowUpRight size={15} />
              </button>
            ))}
          </div>
        )}
      </div>
      <footer>
        <button className="link" onClick={() => show("method")}>
          Methodology
        </button>
        <button className="link" onClick={() => show("sources")}>
          Data sources
        </button>
        <privacy-settings />
      </footer>
    </main>
  );
}
