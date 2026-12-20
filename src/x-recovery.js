import { load, checkAbort, failure } from "./public-request.js";

const same = (value, expected) =>
  typeof value === "string" && value.toLowerCase() === expected.toLowerCase();
const count = (x) => (Number.isSafeInteger(x) && x >= 0 ? x : null);

// The public get_profile tool returns plain text. Only keep outer post links
// on the expected host and account. Quoted text follows the permalink.
export function recentPosts(payload, handle) {
  const result = payload?.result;
  const content = result?.content?.[0];
  if (
    result?.isError ||
    content?.type !== "text" ||
    typeof content.text !== "string"
  )
    return null;
  const raw = content.text.replaceAll("\r", "");
  const boundary = raw.indexOf("\n## Recent posts\n");
  if (boundary < 0) return null;
  const head = raw.slice(0, boundary).trimEnd().split("\n");
  if (
    !same(head[0], "# @" + handle) ||
    !same(head.at(-1), "https://www.xitter.cf/" + handle)
  )
    return null;
  const name = head[1]?.trim() || handle;
  const totals = head
    .at(-2)
    ?.match(/^([\d,]+) followers, ([\d,]+) following, ([\d,]+) posts$/);
  const stats = {};
  if (totals)
    for (const [i, k] of ["Followers", "Following", "Lifetime posts"].entries())
      stats[k] = count(Number(totals[i + 1].replaceAll(",", "")));
  const posts = new Map();
  const lines = raw.slice(boundary).split("\n");
  let start = -1;
  for (const [i, line] of lines.entries()) {
    if (/^@\w+ \(.*\)$/.test(line) && !lines[i - 1]?.trim()) {
      start = same(line, "@" + handle + " (" + name + ")") ? i + 1 : -1;
      continue;
    }
    const match = line.match(
      /^https:\/\/www\.xitter\.cf\/(\w+)\/status\/(\d{1,20})$/,
    );
    if (!match || start < 0) continue;
    if (same(match[1], handle) && !posts.has(match[2])) {
      posts.set(match[2], {
        id: match[2],
        title: lines.slice(start, i).join(" ").trim(),
      });
    }
    start = -1;
    if (posts.size >= 8) break;
  }
  return {
    name,
    stats,
    bio: head
      .slice(2, totals ? -2 : -1)
      .join(" ")
      .trim(),
    posts: [...posts.values()],
  };
}

function metrics(data, handle, id, fx) {
  const t = fx ? data?.tweet : data;
  if (
    !t ||
    (fx ? t.id : t.tweetID) !== id ||
    !same(fx ? t.author?.screen_name : t.user_screen_name, handle) ||
    (fx ? t.reposted_by || t.author?.protected : t.retweet)
  )
    return null;
  const likes = count(t.likes),
    views = fx ? count(t.views) : null;
  if (likes === null && views === null) return null;
  return {
    views,
    likes,
    comments: count(t.replies),
    title: typeof t.text === "string" ? t.text : undefined,
  };
}

// The primary timeline may be inaccessible from a visitor's browser. This
// reader works without Jina. Validate each metric against both author and ID.
export async function recentX(handle, signal, issues, progress) {
  if (!/^\w{1,15}$/.test(handle)) return null;
  let feed;
  try {
    const raw = await load("https://www.xitter.cf/mcp", signal, {
      timeout: 8500,
      rpc: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "get_profile", arguments: { username: handle } },
      },
    });
    feed = recentPosts(raw, handle);
  } catch (e) {
    checkAbort(signal);
    issues.push("Direct Teapawt lookup failed (" + failure(e) + ").");
    return null;
  }
  if (!feed?.posts.length) {
    issues.push("Teapawt returned no matching recent posts.");
    return null;
  }
  progress(
    "Checking public counts for " + feed.posts.length + " recent posts…",
  );
  const sources = ["Teapawt"];
  for (const fx of [true, false]) {
    // Keep a single outcome across the report. VX returns likes, not views.
    if (!fx && feed.posts.some((p) => p.views != null || p.likes != null))
      break;
    const provider = fx ? "FxTwitter" : "VxTwitter";
    const base =
      "https://api." + provider.toLowerCase() + ".com/" + handle + "/status/";
    let stopped = false,
      found = 0;
    async function enrich(p) {
      try {
        const data = await load(base + p.id, signal, { timeout: 4500 });
        const values = metrics(data, handle, p.id, fx);
        if (!values) return;
        Object.assign(p, values, { title: values.title ?? p.title });
        found++;
      } catch (e) {
        checkAbort(signal);
        if (e.status === 404) return;
        if (!stopped)
          issues.push(
            provider + " counts were unavailable (" + failure(e) + ").",
          );
        stopped = true;
      }
    }
    // Try one request before queueing more. Stop a source on rate limits.
    await enrich(feed.posts[0]);
    for (let i = 1; !stopped && i < feed.posts.length; i += 3) {
      checkAbort(signal);
      await Promise.all(feed.posts.slice(i, i + 3).map(enrich));
    }
    if (found) sources.push(provider);
    else if (!stopped) issues.push(provider + " returned no verified metrics.");
  }
  checkAbort(signal);
  return { ...feed, via: sources.join(" + ") };
}
