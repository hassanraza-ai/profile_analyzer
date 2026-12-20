// Public sources do not expose a trustworthy "all posts retrieved" flag.
// Keep a per-report work queue, including the cursor needed to resume a scan.
import { parsePublic, publicTimeline } from "./public.js";
import { load, checkAbort, failure } from "./public-request.js";

export const pace = 3300;
const names = {
  posts: "X posts",
  with_replies: "X posts and replies",
  media: "X media",
  popular: "Popular X posts",
  highlights: "X highlights",
  activity: "LinkedIn activity",
  articles: "LinkedIn articles",
  article: "Author articles",
  next: "LinkedIn updates",
};
const pulse =
  /^https:\/\/www\.linkedin\.com\/pulse\/[\p{L}\p{N}\p{M}_%.~-]{2,700}\/?$/u;

function task(feed, link = "") {
  return { feed, link, label: names[feed], key: feed + "|" + link };
}
function continuation(page, feed) {
  return page.cursor && page.cursorFeed === feed
    ? task(feed, page.cursor)
    : null;
}
function enqueue(state, jobs) {
  for (const job of jobs) {
    if (!job || state.seen.has(job.key)) continue;
    state.queue.push(job);
    state.seen.add(job.key);
  }
}
function addLinkedIn(state, page, known) {
  enqueue(
    state,
    (page.next || []).map((link) => task("next", link)),
  );
  // A public article may explicitly list other pieces by this author.
  // Verify every additional byline on its own page before including metrics.
  const articles = page.posts.filter(
    (p) => pulse.test(p.url) && !known.has(p.id),
  );
  if (articles.length && !page.related) {
    articles.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    enqueue(state, [task("article", articles[0].url)]);
  }
  for (const href of page.related || []) {
    if (pulse.test(href) && !known.has(href.replace(/\/$/, ""))) {
      enqueue(state, [task("article", href)]);
    }
  }
}
export function startHistory(r) {
  if (r.source !== "Public" || r.scan) return r;
  const scan = {
    pages: 1,
    duplicates: 0,
    seen: new Set(),
    signatures: new Set(),
    queue: [],
    failed: [],
    notes: [],
    blanks: {},
    nextAt: Date.now() + pace,
  };
  if (r.archive) {
    enqueue(scan, [
      continuation(r, "posts"),
      task("with_replies"),
      task("media"),
      ...(r.extraFeeds || []).map((feed) => task(feed)),
    ]);
  } else if (r.platform === "X") {
    // The initial report may come from the short direct feed during a temporary outage.
    enqueue(scan, [task("posts")]);
    scan.nextAt = Date.now() + 12000;
    scan.waiting = "Trying the full timeline again";
  } else if (r.platform === "LinkedIn") {
    enqueue(
      scan,
      r.kind === "in"
        ? [
            task("activity", r.url + "recent-activity/posts/"),
            task("articles", r.url + "recent-activity/articles/"),
            task("activity", r.url + "recent-activity/all/"),
          ]
        : [task("activity", r.url + "posts/")],
    );
    addLinkedIn(scan, r, new Set());
  } else return r;
  if (r.issues?.some((s) => s.includes("(429)"))) {
    scan.nextAt = Date.now() + 65000;
    scan.waiting = "Public reader rate limited";
  }
  return { ...r, scan };
}

async function read(r, job, signal) {
  const target = { id: r.handle, kind: r.kind, platform: r.platform };
  if (r.platform === "X") {
    const { feed, link } = job;
    if (
      !["posts", "with_replies", "media", "popular", "highlights"].includes(
        feed,
      ) ||
      (link && !/^[\w%.-]{1,1200}$/.test(link))
    )
      throw Error("Invalid pagination data");
    const suffix =
      feed === "popular"
        ? "?sort=popular" + (link ? "&cursor=" + link : "")
        : (feed === "posts" ? "" : "/" + feed) +
          (link
            ? (feed === "media" ? "?view=timeline&cursor=" : "?cursor=") + link
            : "");
    const page = await publicTimeline(target, signal, suffix);
    return page.archive ? page : null;
  }
  const isArticle = job.feed === "article";
  if (isArticle ? !pulse.test(job.link) : !job.link.startsWith(r.url))
    throw Error("Invalid LinkedIn page");
  const html = await load("https://r.jina.ai/" + job.link, signal, {
    html: true,
    timeout: 25000,
  });
  const page = parsePublic(
    { ...target, page: job.link, article: isArticle ? job.link : undefined },
    html,
  );
  return page.name ? page : null;
}
function addNote(scan, message) {
  if (!scan.notes.includes(message)) scan.notes.push(message);
}
function waitFor(error) {
  const raw = error.retryAfter;
  const period =
    raw && /^\d+$/.test(raw)
      ? Number(raw) * 1000
      : Date.parse(raw) - Date.now();
  return Math.max(
    error.status === 429 ? 65000 : 8000,
    Number.isFinite(period) ? period : 0,
  );
}
export function toggleHistory(r) {
  const scan = { ...r.scan };
  if (!scan.queue.length) {
    scan.queue = [...scan.failed, ...(scan.deferred || [])].map(
      ({ feed, link }) => task(feed, link),
    );
    scan.deferred = [];
    scan.blanks = {};
    scan.failed = [];
    scan.error = null;
    scan.paused = false;
  } else scan.paused = !scan.paused;
  return { ...r, scan };
}
export async function advanceHistory(r, signal) {
  if (!r.scan?.queue.length || r.scan.paused) return r;
  checkAbort(signal);
  const [job, ...queue] = r.scan.queue;
  const scan = {
    ...r.scan,
    queue,
    notes: [...r.scan.notes],
    seen: new Set(r.scan.seen),
    signatures: new Set(r.scan.signatures),
    nextAt: Date.now() + pace,
    waiting: null,
  };
  let page;
  try {
    page = await read(r, job, signal);
    checkAbort(signal);
  } catch (error) {
    checkAbort(signal);
    const message = job.label + " · " + failure(error);
    if (
      error.status === 429 ||
      error.status >= 500 ||
      ["TypeError", "TimeoutError"].includes(error.name)
    ) {
      scan.nextAt = Date.now() + waitFor(error);
      if (!job.retried) {
        queue.unshift({ ...job, retried: true });
        scan.waiting = message;
        return { ...r, scan };
      }
      if (error.status === 429) {
        scan.waiting = message;
        scan.paused = true;
        queue.unshift({ ...job, retried: false });
        return { ...r, scan };
      }
    }
    scan.failed = [...scan.failed, job];
    scan.error = message;
    return { ...r, scan };
  }
  if (!page) {
    addNote(scan, job.label + " did not return a verifiable public page.");
    return { ...r, scan };
  }
  scan.pages++;
  const index = new Map(r.posts.map((p, i) => [p.id, i]));
  if (r.platform === "X") {
    if (!r.archive && job.feed === "posts" && !job.link) {
      if (r.metric === "Likes" && !page.posts.some((p) => p.views != null))
        return { ...r, scan };
      // Never reuse like counts as views when switching to the larger feed.
      const previous =
        r.metric === "Likes"
          ? r.posts.map((p) => ({ ...p, views: null }))
          : r.posts;
      const full = startHistory(page);
      scan.queue = full.scan.queue.filter((t) => t.feed !== "posts");
      for (const t of scan.queue) scan.seen.add(t.key);
      r = { ...r, ...page, posts: previous, issues: [], recent: false };
    }
    const next = continuation(page, job.feed);
    scan.blanks = {
      ...scan.blanks,
      [job.feed]: page.posts.length ? 0 : (scan.blanks[job.feed] || 0) + 1,
    };
    const fingerprint =
      job.feed +
      "|" +
      page.posts
        .map((p) => p.id)
        .sort()
        .join(",");
    if (next && scan.seen.has(next.key))
      addNote(scan, job.label + " returned a repeated page link.");
    else if (next && page.posts.length && scan.signatures.has(fingerprint))
      addNote(scan, job.label + " repeated a page.");
    else if (next && scan.blanks[job.feed] >= 3) {
      addNote(
        scan,
        job.label +
          " returned three consecutive pages with no matching posts. Other feeds continue independently.",
      );
      scan.deferred = [...(scan.deferred || []), next];
    } else enqueue(scan, [next]);
    if (page.posts.length) scan.signatures.add(fingerprint);
  } else {
    const fingerprint =
      "linkedin|" +
      page.posts
        .map((p) => p.id)
        .sort()
        .join(",");
    if (job.feed === "next" && scan.signatures.has(fingerprint)) {
      addNote(scan, "LinkedIn returned a repeated activity page.");
    } else {
      addLinkedIn(scan, page, index);
      if (job.feed === "next") scan.signatures.add(fingerprint);
    }
  }
  const posts = r.posts.slice();
  for (const p of page.posts) {
    if (!index.has(p.id)) {
      index.set(p.id, posts.length);
      posts.push(p);
    } else {
      scan.duplicates++;
      const i = index.get(p.id),
        old = posts[i];
      posts[i] = {
        ...old,
        title: old.title || p.title,
        date: old.date ?? p.date,
        views: old.views ?? p.views,
        likes: old.likes ?? p.likes,
        comments: old.comments ?? p.comments,
      };
    }
  }
  return {
    ...r,
    posts,
    scan,
    includesReplies: r.includesReplies || job.feed === "with_replies",
    retrieved: page.retrieved,
    via:
      r.via === "Microlink" && posts.length
        ? "Jina Reader and Microlink"
        : r.via,
    issues:
      r.platform === "LinkedIn" && posts.some((p) => p.views != null)
        ? []
        : r.issues,
  };
}
