// Public lookups run on the visitor's device, including on static GitHub Pages.
// Parse an inert document only. Never inject remote markup into the application.
import { parseHTML } from "linkedom";
import { profile } from "./profiles.js";
import { load, checkAbort, failure } from "./public-request.js";
import { recentX } from "./x-recovery.js";

export const publicSources = {
  X: "X timelines from Teapawt or X via Jina Reader. If unavailable, Teapawt can supply recent posts directly. FxTwitter supplies public totals and post counts. VxTwitter supplies likes and replies when views are unavailable.",
  LinkedIn:
    "Personal profiles and companies. Public posts and article headlines use reactions. Impressions are private.",
};
function canonical({ id, kind, platform }) {
  const name = encodeURIComponent(id);
  return {
    X: "https://x.com/" + name,
    LinkedIn: "https://www.linkedin.com/" + kind + "/" + name + "/",
  }[platform];
}
const clean = (s) => s?.replace(/\s+/gu, " ").trim() || "";
const number = (n) =>
  n != null && /^\d+$/.test(String(n)) && Number.isSafeInteger(+n) ? +n : null;
const text = (x) => clean(x?.textContent);
const attr = (el, key) => el?.getAttribute(key);
const meta = (d, key) =>
  attr(d.querySelector('meta[property="og:' + key + '"]'), "content") || "";
const iso = (x) =>
  x != null && Number.isFinite(Date.parse(x))
    ? new Date(x).toISOString()
    : null;
const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();
function count(value) {
  const m = String(value)
    .replaceAll(",", "")
    .match(/^(\d+(?:\.\d+)?)\s*(k|m|b|thousand|million|billion)?$/i);
  if (!m) return null;
  return number(
    Math.round(
      +m[1] * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2]?.[0]?.toLowerCase()] || 1),
    ),
  );
}
function getJSON(el) {
  try {
    return JSON.parse(el.textContent);
  } catch {
    return null;
  }
}
function summary(d) {
  const description = meta(d, "description");
  const stats = {};
  for (const [label, rx] of Object.entries({
    Followers: "followers",
    Following: "following",
    Posts: "posts",
    "Talking about this": "talking about this",
  })) {
    const value = description.match(
      new RegExp("([0-9][0-9,.]*[KMB]?) " + rx + "\\b", "i"),
    )?.[1];
    if (value) stats[label] = value;
  }
  return stats;
}
function record(id, title, date, views, likes, comments, url) {
  return {
    id: String(id),
    title: clean(title).slice(0, 12000),
    date: iso(date),
    views: number(views),
    likes: number(likes),
    comments: number(comments),
    url,
  };
}
function linkedin(d, r, target) {
  const nodes = [...d.querySelectorAll('script[type="application/ld+json"]')]
    .flatMap((el) => getJSON(el))
    .flatMap((x) => x?.["@graph"] || x)
    .filter(Boolean);
  function owner(url) {
    try {
      const p = profile(url);
      return (
        p.platform === "LinkedIn" && p.kind === r.kind && same(p.id, r.handle)
      );
    } catch {
      return false;
    }
  }
  const article =
    target.article &&
    nodes.find(
      (n) =>
        n["@type"] === "Article" &&
        owner(n.author?.url) &&
        (n.url || n.mainEntityOfPage) === target.article,
    );
  if (target.article && !article) return;
  const who = nodes.find(
    (n) => ["Person", "Organization"].includes(n["@type"]) && owner(n.url),
  );
  const match = d.title?.match(/^(.+?)(?: - .*?)? \| LinkedIn$/);
  if (!article && !who && !match) return;
  const canonicalURL =
    meta(d, "url") || attr(d.querySelector('link[rel="canonical"]'), "href");
  if (!article && !who && canonicalURL && !owner(canonicalURL)) return;
  r.name = article?.author.name || who?.name || match?.[1] || r.handle;
  if (/sign in|not found|login|join linkedin/i.test(r.name)) {
    r.name = null;
    return;
  }
  r.bio = who?.description || meta(d, "description");
  r.stats = summary(d);
  function interactions(n, type) {
    return number(
      [n.interactionStatistic].flat().find((x) => {
        const value = x?.interactionType?.["@type"] || x?.interactionType;
        return (
          typeof value === "string" &&
          value.split("/").pop() === type + "Action"
        );
      })?.userInteractionCount,
    );
  }
  const followers = who && interactions(who, "Follow");
  if (followers != null) r.stats.Followers = followers;
  // Nested LinkedIn cards can contain a quoted author and their own counters.
  // Pair each outer post with only its own reactions and comments.
  const selector =
    ".main-article-card,.profile-activity-card,article.main-feed-activity-card";
  const cards = new Map();
  const linkKey = (url) =>
    url.match(/activity-(\d+)/)?.[1] || url.split("?")[0].replace(/\/$/, "");
  const validLink = (url) =>
    typeof url === "string" &&
    /^https:\/\/(?:[\w-]+\.)?linkedin\.com\/(posts|pulse)\//.test(url);
  for (const card of d.querySelectorAll(selector)) {
    if (card.parentElement?.closest(selector)) continue;
    const own = (sel) =>
      [...card.querySelectorAll(sel)].find(
        (node) => node.closest(selector) === card,
      );
    const isArticle = card.matches(".main-article-card");
    const author = attr(
      own(
        'a[data-tracking-control-name="publisher-author-card"],a[data-tracking-control-name$="feed-actor-name"]',
      ),
      "href",
    );
    if (
      !isArticle &&
      (!owner(author) ||
        own('[data-tracking-control-name$="feed-reaction-header"]'))
    )
      continue;
    const link = attr(
      own('a[href*="/posts/"],a[href*="/pulse/"]'),
      "href",
    )?.split("?")[0];
    const urn = attr(card, "data-activity-urn")?.match(
      /^urn:li:activity:(\d{18,20})$/,
    )?.[1];
    if (!urn && !validLink(link)) continue;
    const key = urn || linkKey(link);
    const counts = {
      reactions: number(
        attr(own("[data-num-reactions]"), "data-num-reactions"),
      ),
      comments: number(attr(own("[data-num-comments]"), "data-num-comments")),
      title: isArticle
        ? ""
        : text(
            own(
              '[data-test-id="main-feed-activity-card__commentary"],.see-more-text',
            ),
          ),
      url: urn
        ? "https://www.linkedin.com/feed/update/urn:li:activity:" + urn + "/"
        : link,
      date: attr(own("time[datetime]"), "datetime"),
    };
    cards.set(key, counts);
  }
  for (const n of nodes) {
    if (
      !["SocialMediaPosting", "DiscussionForumPosting", "Article"].includes(
        n["@type"],
      ) ||
      ![n.author].flat().some((author) => owner(author?.url))
    )
      continue;
    const url = n.url || n.mainEntityOfPage?.["@id"] || n.mainEntityOfPage;
    if (!validLink(url)) continue;
    const key = linkKey(url);
    const reactions = interactions(n, "Like") ?? cards.get(key)?.reactions;
    const title = n["@type"] === "Article" ? n.headline : n.text || n.headline;
    if (!title) continue;
    r.posts.push(
      record(
        key,
        title,
        n.datePublished,
        reactions,
        null,
        cards.get(key)?.comments ?? interactions(n, "Comment"),
        url,
      ),
    );
  }
  for (const [id, card] of cards) {
    if (!card.title || r.posts.some((p) => p.id === id)) continue;
    r.posts.push(
      record(
        id,
        card.title,
        card.date,
        card.reactions,
        null,
        card.comments,
        card.url,
      ),
    );
  }
  // Only public activity pages for this exact account can extend the queue.
  // Never follow a signup redirect or an arbitrary URL embedded in post text.
  r.next = [];
  for (const a of d.querySelectorAll(
    'a[rel~="next"],a[aria-label="Next"],a[aria-label="Next page"],link[rel="next"],a[data-tracking-control-name$="pagination-next"]',
  )) {
    try {
      const u = new URL(attr(a, "href"), target.page || r.url);
      if (!owner(u.href) || u.protocol !== "https:") continue;
      const section = u.pathname.split("/").filter(Boolean).slice(2).join("/");
      const key = ["page", "start"].find((k) =>
        /^\d{1,9}$/.test(u.searchParams.get(k)),
      );
      if (key)
        r.next.push(
          r.url +
            (section ? section + "/" : "") +
            "?" +
            key +
            "=" +
            u.searchParams.get(key),
        );
    } catch {}
  }
  if (article) {
    r.related = [];
    for (const section of d.querySelectorAll("section.stacked-articles")) {
      if (
        !same(text(section.querySelector("h2")), "More articles by " + r.name)
      )
        continue;
      for (const a of section.querySelectorAll(
        '.main-article-card a[href*="/pulse/"]',
      )) {
        const href = attr(a, "href")?.split("?")[0];
        if (href) r.related.push(href);
      }
    }
  }
  r.metric = "Reactions";
}
function postDate(id) {
  if (!/^\d{15,20}$/.test(id)) return null;
  const stamp = Number(BigInt(id) >> 22n) + 1288834974657;
  return stamp <= Date.now() + 86400000 ? new Date(stamp).toISOString() : null;
}
// Public archive cards include other authors in quotes, reposts and thread context.
// Only accept a matching profile header AND a matching outer status permalink.
function archive(d, r) {
  const handle = text(d.querySelector(".profile-card-username")).replace(
    /^@/,
    "",
  );
  if (!same(handle, r.handle)) return;
  r.name = text(d.querySelector(".profile-card-fullname")) || handle;
  r.bio = text(d.querySelector(".profile-bio"));
  for (const [field, label] of [
    ["followers", "Followers"],
    ["following", "Following"],
    ["posts", "Lifetime posts"],
  ]) {
    const node = d.querySelector(
      ".profile-statlist ." + field + " .profile-stat-num",
    );
    const value = count(attr(node, "title") || text(node));
    if (value != null) r.stats[label] = value;
  }
  const media = count(
    attr(d.querySelector(".photo-rail-media-badge"), "title"),
  );
  if (media != null) r.stats["Media posts"] = media;
  for (const card of d.querySelectorAll(".timeline-item")) {
    const author = attr(card, "data-username");
    if (author && !same(author, handle)) continue;
    const href = attr(card.querySelector(":scope > a.tweet-link"), "href");
    const m = href?.match(/^\/(\w+)\/status\/(\d{1,20})(?:#m)?$/);
    if (!m || !same(m[1], handle) || card.querySelector(".retweet-header"))
      continue;
    const body = card.querySelector(":scope > .tweet-body > .tweet-content");
    if (!body) continue;
    for (const link of body.querySelectorAll('a[href^="http"]')) link.remove();
    function stat(key) {
      const icon = card.querySelector(
        ":scope > .tweet-body > .tweet-stats .icon-" + key,
      );
      return count(text(icon?.closest(".tweet-stat")));
    }
    r.posts.push(
      record(
        m[2],
        text(body),
        postDate(m[2]),
        stat("views"),
        stat("heart"),
        stat("comment"),
        "https://x.com/" + handle + "/status/" + m[2],
      ),
    );
  }
  // Never fetch a supplied URL. Retain only a cursor for this exact profile.
  for (const a of d.querySelectorAll(".show-more a")) {
    const next = attr(a, "href")?.match(
      /^\/(\w+)(?:\/(with_replies|media|highlights))?\?(?:(view=timeline|sort=popular)&)?cursor=([\w%.-]{1,1200})$/,
    );
    if (next && same(next[1], handle)) {
      r.cursor = next[4];
      r.cursorFeed =
        next[2] || (next[3] === "sort=popular" ? "popular" : "posts");
    }
  }
  r.extraFeeds = [...d.querySelectorAll("a[href]")]
    .map((a) => attr(a, "href"))
    .filter(
      (h) =>
        same(h, "/" + handle + "?sort=popular") ||
        same(h, "/" + handle + "/highlights"),
    )
    .map((h) => (h.endsWith("highlights") ? "highlights" : "popular"));
  r.via = "Teapawt via Jina Reader";
  r.archive = true;
}
export async function publicTimeline(target, signal, suffix = "") {
  const data = await load(
    "https://r.jina.ai/https://www.xitter.cf/" +
      encodeURIComponent(target.id) +
      suffix,
    signal,
    { html: true, timeout: suffix ? 20000 : 12000 },
  );
  return parsePublic(target, data);
}
function twitter(d, r) {
  if (d.querySelector(".profile-card-username")) return archive(d, r);
  const title = d.title.match(/^(.+) \(@([\w]+)\) (?:\/|on) X$/i);
  if (title && same(title[2], r.handle)) {
    r.name = title[1];
    for (const el of d.querySelectorAll(
      'a[href$="/following"],a[href$="/verified_followers"],a[href$="/followers"]',
    )) {
      const parts = text(el).match(/^([\d.,]+[KMB]?) (Following|Followers)$/);
      if (parts) r.stats[parts[2]] = parts[1];
    }
  }
  for (const card of d.querySelectorAll("article")) {
    if (card.parentElement?.closest("article")) continue;
    const own = (sel) =>
      [...card.querySelectorAll(sel)].filter(
        (el) => el.closest("article") === card,
      );
    const href = own('a[href*="/status/"]')
      .map((a) => attr(a, "href"))
      .find((h) => /\/status\/\d+$/.test(h));
    const match = href?.match(/\/([\w]+)\/status\/(\d+)$/);
    if (!match || !same(match[1], r.handle)) continue;
    const id = match[2];
    const body = own('[data-testid="tweetText"], [lang]')[0];
    if (!body) continue;
    for (const a of body.querySelectorAll('a[href^="https://t.co/"]'))
      a.remove();
    const labels = own("[aria-label]")
      .map((el) => attr(el, "aria-label"))
      .join(" ");
    function metric(key) {
      return count(
        labels.match(
          new RegExp("(?:^|\\s)([\\d,.]+[KMB]?) (?:" + key + ")\\b", "i"),
        )?.[1],
      );
    }
    const date = attr(own("time")[0], "datetime") || postDate(id);
    r.posts.push(
      record(
        id,
        text(body),
        date,
        metric("views?"),
        metric("likes?"),
        metric("replies|reply"),
        "https://x.com/" + r.handle + "/status/" + id,
      ),
    );
  }
  if (r.posts.length && !r.posts.some((p) => p.views != null)) {
    r.metric = "Likes";
    r.posts.forEach((p) => (p.views = p.likes));
  }
}
export function parsePublic(target, html) {
  const r = {
    platform: target.platform,
    kind: target.kind,
    name: null,
    handle: target.id,
    url: canonical(target),
    posts: [],
    metric: target.platform === "LinkedIn" ? "Reactions" : "Views",
    stats: {},
    source: "Public",
    retrieved: new Date().toISOString(),
    via: "Jina Reader",
  };
  if (html) {
    const d = parseHTML(html).document;
    const read = {
      X: twitter,
      LinkedIn: linkedin,
    }[target.platform];
    read(d, r, target);
  }
  r.posts = [...new Map(r.posts.map((p) => [p.id, p])).values()];
  return r;
}
function asRecentReport(target, feed, issues) {
  const r = parsePublic(target, "");
  const metric =
    feed.posts.some((p) => p.views != null) ||
    !feed.posts.some((p) => p.likes != null)
      ? "Views"
      : "Likes";
  const posts = feed.posts.map((p) =>
    record(
      p.id,
      p.title,
      postDate(p.id),
      metric === "Views" ? p.views : p.likes,
      p.likes,
      p.comments,
      r.url + "/status/" + p.id,
    ),
  );
  return { ...r, ...feed, metric, posts, issues, recent: true };
}

export async function publicReport(target, signal, progress = () => {}) {
  const url = canonical(target);
  const issues = [];
  let r;
  let timeline,
    recent,
    readerDown = false;
  if (target.platform === "X") {
    progress("Reading the public X timeline…");
    try {
      timeline = await publicTimeline(target, signal);
      if (timeline.posts.some((p) => p.views != null)) return timeline;
      issues.push("The timeline returned no posts with views.");
    } catch (e) {
      checkAbort(signal);
      readerDown = !e.status || e.status === 429;
      issues.push("Timeline via Jina Reader: " + failure(e) + ".");
    }
    progress("The timeline had no counts. Checking recent posts directly…");
    const feed = await recentX(target.id, signal, issues, progress);
    if (feed) {
      recent = asRecentReport(target, feed, issues);
      if (readerDown || recent.posts.some((p) => p.views != null))
        return recent;
    }
    progress("Checking the profile for other public data…");
  }
  if (target.platform === "LinkedIn")
    progress("Reading public LinkedIn posts and reactions…");
  const [page, account] = await Promise.allSettled([
    readerDown
      ? null
      : load("https://r.jina.ai/" + url, signal, {
          html: true,
          timeout: target.platform === "X" ? 8000 : 30000,
        }).then((html) => parsePublic(target, html)),
    target.platform === "X" && !recent
      ? load(
          "https://api.fxtwitter.com/" + encodeURIComponent(target.id),
          signal,
          { timeout: 5500 },
        )
      : null,
  ]);
  checkAbort(signal);
  r = page.value?.posts.some((p) => p.views != null)
    ? page.value
    : timeline?.posts.length
      ? timeline
      : recent ||
        (page.value?.posts.length
          ? page.value
          : timeline?.archive
            ? timeline
            : page.value || parsePublic(target, ""));
  if (
    target.platform === "LinkedIn" &&
    page.status === "fulfilled" &&
    !r.posts.length &&
    !r.name
  ) {
    // Some public activity sections are available even when a profile has no preview.
    const path = target.kind === "in" ? "recent-activity/posts/" : "posts/";
    progress("Checking the public activity section…");
    try {
      const activity = await load("https://r.jina.ai/" + url + path, signal, {
        html: true,
        timeout: 12000,
      });
      const alternate = parsePublic({ ...target, page: url + path }, activity);
      if (alternate.posts.length) r = alternate;
    } catch (e) {
      checkAbort(signal);
      issues.push("Public activity lookup failed (" + failure(e) + ").");
    }
  }
  if (target.platform === "LinkedIn" && !r.posts.some((p) => p.views != null)) {
    issues.push(
      page.status === "rejected"
        ? "LinkedIn via Jina Reader failed (" + failure(page.reason) + ")."
        : r.posts.length
          ? "LinkedIn returned text without public reaction counts."
          : "LinkedIn did not expose authored posts on its public page. More activity may require sign-in.",
    );
  }
  const u = account.value?.user;
  if (u && same(u.screen_name, target.id) && !u.protected) {
    r.name = u.name || u.screen_name;
    r.bio = u.description;
    r.stats = {
      Followers: number(u.followers),
      Following: number(u.following),
      "Lifetime posts": number(u.tweets),
      "Media posts": number(u.media_count),
    };
    r.via =
      r.posts.length || r.archive ? r.via + " and FxTwitter" : "FxTwitter";
  }
  if (
    ["X", "LinkedIn"].includes(target.platform) &&
    !r.name &&
    !r.posts.length
  ) {
    const fallback = await load(
      "https://api.microlink.io/?url=" + encodeURIComponent(url),
      signal,
    ).catch(() => null);
    const m = fallback?.data;
    if (
      m?.title &&
      m.url &&
      !/not found|sign in|login|join linkedin/i.test(m.title) &&
      m.description &&
      /\| LinkedIn$|\) on X$/.test(m.title)
    ) {
      let p;
      try {
        p = profile(m.url);
      } catch {}
      if (
        p?.platform === target.platform &&
        p.kind === target.kind &&
        same(p.id, target.id)
      ) {
        r.name = m.author || m.title.split(" |")[0];
        r.bio = m.description;
        r.via = "Microlink";
        const followers = m.description.match(/([\d,]+) followers/i)?.[1];
        if (followers) r.stats.Followers = followers;
      }
    }
  }
  checkAbort(signal);
  if (issues.length) r.issues = issues;
  if (
    !r.posts.length &&
    (!r.name || (!r.bio && !Object.values(r.stats).some((x) => x != null)))
  )
    throw Error(
      "No public data was returned for this " +
        target.platform +
        " profile. " +
        (issues.length
          ? issues.join(" ")
          : "Check the link or retry later. The platform may require sign-in or limit public access."),
    );
  r.name = r.name || target.id;
  return r;
}
