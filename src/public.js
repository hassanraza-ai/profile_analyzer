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
  YouTube:
    "Visible videos and approximate view counts. Relative publication ages are not treated as exact dates.",
  Instagram:
    "Profile totals and any public grid captions. Engagement is often hidden.",
  Facebook:
    "Public Page totals when available. Facebook often limits post access for visitors.",
  TikTok: "Profile totals and any public videos with visible metrics.",
  Bluesky:
    "Up to 100 public feed entries. Excludes reposts and replies. Uses likes.",
};
function canonical({ id, kind, platform }) {
  const name = encodeURIComponent(id);
  return {
    X: "https://x.com/" + name,
    LinkedIn: "https://www.linkedin.com/" + kind + "/" + name + "/",
    Instagram: "https://www.instagram.com/" + name + "/",
    Facebook: "https://www.facebook.com/" + name + "/",
    TikTok: "https://www.tiktok.com/@" + name,
    YouTube:
      "https://www.youtube.com/" +
      { id: "channel/", forHandle: "@", forUsername: "user/" }[kind] +
      name +
      "/videos",
    Bluesky: "https://bsky.app/profile/" + name,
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
function linkedin(d, r) {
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
  const who = nodes.find(
    (n) => ["Person", "Organization"].includes(n["@type"]) && owner(n.url),
  );
  const match = d.title?.match(/^(.+?)(?: - .*?)? \| LinkedIn$/);
  if (!who && !match) return;
  if (!who && meta(d, "url") && !owner(meta(d, "url"))) return;
  r.name = who?.name || match[1];
  if (/sign in|not found|login|join linkedin/i.test(r.name)) {
    r.name = null;
    return;
  }
  r.bio = who?.description || meta(d, "description");
  r.stats = summary(d);
  function interactions(n, type) {
    return number(
      [n.interactionStatistic]
        .flat()
        .find((x) => x?.interactionType?.endsWith("/" + type + "Action"))
        ?.userInteractionCount,
    );
  }
  const followers = who && interactions(who, "Follow");
  if (followers != null) r.stats.Followers = followers;
  const cards = new Map();
  for (const card of d.querySelectorAll(
    ".main-article-card,.profile-activity-card,article.main-feed-activity-card",
  )) {
    const link = attr(
      card.querySelector('a[href*="/pulse/"],a[href*="/posts/"]'),
      "href",
    )?.split("?")[0];
    const id = attr(card, "data-activity-urn")?.split(":").pop();
    const key = id || link;
    if (!key) continue;
    const comments = number(
      attr(card.querySelector("[data-num-comments]"), "data-num-comments"),
    );
    cards.set(key, comments);
  }
  for (const n of nodes) {
    if (
      !["SocialMediaPosting", "DiscussionForumPosting", "Article"].includes(
        n["@type"],
      ) ||
      !owner(n.author?.url)
    )
      continue;
    const url = n.url || n.mainEntityOfPage;
    if (
      typeof url !== "string" ||
      !/^https:\/\/(?:[\w-]+\.)?linkedin\.com\/(posts|pulse)\//.test(url)
    )
      continue;
    const key = url.match(/activity-(\d+)/)?.[1] || url;
    const reactions = interactions(n, "Like");
    const title = n["@type"] === "Article" ? n.headline : n.text || n.headline;
    if (!title) continue;
    r.posts.push(
      record(
        key,
        title,
        n.datePublished,
        reactions,
        null,
        cards.get(key) ?? cards.get(url) ?? interactions(n, "Comment"),
        url,
      ),
    );
  }
  // Some company updates have a visible card but no JSON-LD entry.
  for (const card of d.querySelectorAll("article.main-feed-activity-card")) {
    const id = attr(card, "data-activity-urn")?.split(":").pop();
    if (!/^\d{18,20}$/.test(id) || r.posts.some((p) => p.id === id)) continue;
    const author = attr(
      card.querySelector('a[data-tracking-control-name$="feed-actor-name"]'),
      "href",
    );
    if (
      !owner(author) ||
      card.querySelector('[data-tracking-control-name$="feed-reaction-header"]')
    )
      continue;
    const title = text(
      card.querySelector(
        '[data-test-id="main-feed-activity-card__commentary"]',
      ),
    );
    const reactions = attr(
      card.querySelector("[data-num-reactions]"),
      "data-num-reactions",
    );
    if (title)
      r.posts.push(
        record(
          id,
          title,
          null,
          reactions,
          null,
          cards.get(id),
          "https://www.linkedin.com/feed/update/urn:li:activity:" + id + "/",
        ),
      );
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
    const next = attr(a, "href")?.match(/^\/(\w+)\?cursor=([\w%.-]{1,600})$/);
    if (next && same(next[1], handle)) r.cursor = next[2];
  }
  r.via = "Teapawt via Jina Reader";
  r.archive = true;
}
async function publicTimeline(target, signal, suffix = "") {
  const data = await load(
    "https://r.jina.ai/https://www.xitter.cf/" +
      encodeURIComponent(target.id) +
      suffix,
    signal,
    { html: true, timeout: suffix ? 20000 : 12000 },
  );
  return parsePublic(target, data);
}
export async function moreX(report, signal, replies = false) {
  if (
    !report.archive ||
    report.platform !== "X" ||
    (!replies && !/^[\w%.-]{1,600}$/.test(report.cursor || ""))
  )
    throw Error("No more public posts available.");
  const page = await publicTimeline(
    { platform: "X", id: report.handle },
    signal,
    replies ? "/with_replies" : "?cursor=" + report.cursor,
  );
  checkAbort(signal);
  if (!page.archive || !page.posts.length)
    throw Error("No additional public posts were returned. Try again later.");
  const existing = new Set(report.posts.map((p) => p.id));
  const added = page.posts.filter((p) => !existing.has(p.id));
  if (!added.length)
    throw Error("This page has no new posts for this account.");
  const posts = [...report.posts, ...added].slice(0, 500);
  return {
    ...report,
    posts,
    retrieved: page.retrieved,
    includesReplies: replies || report.includesReplies,
    cursor: replies
      ? report.cursor
      : page.cursor === report.cursor
        ? null
        : page.cursor,
  };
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
function youtube(d, r) {
  r.name =
    text(d.querySelector("h1")) ||
    meta(d, "title") ||
    d.title.replace(/ - YouTube$/, "");
  if (/^YouTube$|^Before you continue/i.test(r.name)) r.name = "";
  for (const link of d.querySelectorAll(
    'h3 a[href*="watch?v="],a#video-title-link',
  )) {
    const id = attr(link, "href")?.match(/[?&]v=([\w-]{11})\b/)?.[1];
    if (!id) continue;
    const card =
      link.closest("yt-lockup-view-model,ytd-rich-item-renderer") ||
      link.parentElement.parentElement;
    const raw =
      attr(card.querySelector('[aria-label$=" views"]'), "aria-label") ||
      attr(link, "aria-label") ||
      "";
    const value =
      raw.match(
        /([\d,.]+(?:\s*(?:million|thousand|billion|[kmb]))?) views?\b/i,
      )?.[1] ||
      text(
        card.querySelector(
          ".ytContentMetadataViewModelMetadataText,#metadata-line span",
        ),
      ).replace(/ views?$/, "");
    r.posts.push(
      record(
        id,
        text(link),
        null,
        count(value),
        null,
        null,
        "https://youtu.be/" + id,
      ),
    );
  }
}
function social(d, r) {
  r.stats = summary(d);
  r.name = meta(d, "title").split(" (@")[0];
  if (!Object.keys(r.stats).length) r.name = null;
  if (r.platform === "Facebook") {
    r.bio = meta(d, "description");
    return;
  }
  r.metric = "Likes";
  for (const el of d.querySelectorAll('script[type="application/json"]')) {
    if (!el.textContent.includes("polaris_ordered_timeline_connection"))
      continue;
    const queue = [getJSON(el)];
    while (queue.length) {
      const obj = queue.pop();
      if (!obj || typeof obj !== "object") continue;
      const list = obj.polaris_ordered_timeline_connection?.edges;
      if (!Array.isArray(list)) {
        for (const child of Object.values(obj)) queue.push(child);
        continue;
      }
      for (const { node: n } of list) {
        if (
          !n?.caption?.text ||
          !/^[-\w]+$/.test(n.code) ||
          (n.user?.username && !same(n.user.username, r.handle))
        )
          continue;
        r.posts.push(
          record(
            n.code,
            n.caption.text,
            null,
            n.like_count,
            n.like_count,
            n.comment_count,
            "https://www.instagram.com/p/" + n.code + "/",
          ),
        );
      }
    }
  }
}
function tiktok(d, r) {
  const data = getJSON(d.querySelector("#__UNIVERSAL_DATA_FOR_REHYDRATION__"))
    ?.__DEFAULT_SCOPE__?.["webapp.user-detail"]?.userInfo;
  const u = data?.user,
    s = data?.statsV2 || data?.stats;
  if (!u || !same(u.uniqueId, r.handle) || u.privateAccount) return;
  r.name = u.nickname || r.handle;
  r.bio = u.signature;
  r.stats = {
    Followers: number(s?.followerCount),
    Following: number(s?.followingCount),
    Likes: number(s?.heartCount),
    Videos: number(s?.videoCount),
  };
  for (const video of data.itemList || []) {
    if (!/^\d+$/.test(video.id)) continue;
    r.posts.push(
      record(
        video.id,
        video.desc,
        video.createTime
          ? new Date(+video.createTime * 1000).toISOString()
          : null,
        video.stats?.playCount,
        video.stats?.diggCount,
        video.stats?.commentCount,
        r.url + "/video/" + video.id,
      ),
    );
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
    metric: "Views",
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
      YouTube: youtube,
      Instagram: social,
      Facebook: social,
      TikTok: tiktok,
    }[target.platform];
    read(d, r);
  }
  r.posts = [...new Map(r.posts.map((p) => [p.id, p])).values()].slice(0, 100);
  return r;
}
async function bluesky(target, signal) {
  const { feed } = await load(
    "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=" +
      encodeURIComponent(target.id) +
      "&limit=100&filter=posts_no_replies",
    signal,
  );
  const r = parsePublic(target, "");
  r.metric = "Likes";
  r.via = "Bluesky";
  for (const { post: p, reason } of feed) {
    if (reason || p.record.reply) continue;
    r.handle = p.author.handle;
    r.name = p.author.displayName || r.handle;
    r.posts.push(
      record(
        p.uri,
        p.record.text,
        p.record.createdAt,
        p.likeCount,
        p.likeCount,
        p.replyCount,
        canonical({ ...target, id: r.handle }) +
          "/post/" +
          encodeURIComponent(p.uri.split("/").pop()),
      ),
    );
  }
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
  if (target.platform === "Bluesky") {
    r = await bluesky(target, signal);
  } else {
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
        const p = profile(m.url);
        if (
          p.platform === target.platform &&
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
