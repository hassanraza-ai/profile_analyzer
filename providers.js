import { profile, sources } from "./src/profiles.js";

const num = (x) =>
  x == null || x === "" || !Number.isSafeInteger(+x) || +x < 0 ? null : +x;
const same = (a, b) => a?.toLowerCase() === b.toLowerCase();
function check(ok) {
  if (!ok)
    throw Error(
      "This URL does not match the connected account. Check the profile or import its CSV.",
    );
}
export function configured(platform, env) {
  return sources[platform][0].split(" ").every((k) => !k || !!env[k]);
}
export async function analyze(input, env = process.env, request = fetch) {
  const { id, platform, kind } = profile(input);
  if (platform === "LinkedIn" && kind === "in")
    throw Error(
      "Use the public lookup for LinkedIn people. The connected API supports company URLs.",
    );
  if (!configured(platform, env))
    throw Error(
      platform +
        " is not connected. Set " +
        sources[platform][0] +
        " on the server or import a CSV for this profile.",
    );
  const signal = AbortSignal.timeout(35000);
  async function get(url, params = {}, headers = {}) {
    const u = new URL(url);
    for (const [key, val] of Object.entries(params))
      if (val != null) u.searchParams.set(key, val);
    let res;
    try {
      res = await request(u, {
        headers,
        signal,
        redirect: "error",
      });
    } catch {
      throw Error(
        "Could not reach " + platform + ". Please retry later or import a CSV.",
      );
    }
    if (!res.ok)
      throw Error(
        platform +
          " returned " +
          res.status +
          ". " +
          (res.status === 429
            ? "Rate limit reached. Try later."
            : "Check the profile, API quota and access permissions."),
      );
    const data = await res.json();
    if (data.error && data.error.code !== "ok")
      throw Error(platform + " denied this request. Check API permissions.");
    return data;
  }
  const auth = (t) => ({ Authorization: "Bearer " + t });
  let name = id,
    handle = id,
    metric = "Impressions",
    posts = [];
  function add(key, title, date, views, likes, comments, url) {
    if (!key || isNaN(new Date(date)) || date == null) return;
    posts.push({
      id: String(key),
      title: title || "",
      date: new Date(date).toISOString(),
      views: num(views),
      likes: num(likes),
      comments: num(comments),
      url,
    });
  }
  if (platform === "X") {
    const api = (path, params) =>
      get(
        "https://api.x.com/2/users/" + path,
        params,
        auth(env.X_BEARER_TOKEN),
      );
    const user = (await api("by/username/" + encodeURIComponent(id))).data;
    if (!user) throw Error("X profile unavailable.");
    name = user.name;
    const result = await api(user.id + "/tweets", {
      max_results: 100,
      exclude: "retweets,replies",
      "tweet.fields": "created_at,public_metrics,note_tweet",
    });
    for (const t of result.data || [])
      add(
        t.id,
        t.note_tweet?.text || t.text,
        t.created_at,
        t.public_metrics?.impression_count,
        t.public_metrics?.like_count,
        t.public_metrics?.reply_count,
        "https://x.com/" + id + "/status/" + t.id,
      );
  } else if (platform === "LinkedIn") {
    if (
      !/^[0-9]+$/.test(env.LINKEDIN_ORG_ID) ||
      !/^[0-9]{6}$/.test(env.LINKEDIN_VERSION)
    )
      throw Error("Use a numeric LinkedIn organization ID and YYYYMM version.");
    check(same(env.LINKEDIN_SLUG, id) || id === env.LINKEDIN_ORG_ID);
    const org = "urn:li:organization:" + env.LINKEDIN_ORG_ID;
    const api = (path) =>
      get(
        "https://api.linkedin.com/rest/" + path,
        {},
        {
          ...auth(env.LINKEDIN_TOKEN),
          "LinkedIn-Version": env.LINKEDIN_VERSION,
          "X-Restli-Protocol-Version": "2.0.0",
        },
      );
    const { elements } = await api(
      "posts?q=author&author=" +
        encodeURIComponent(org) +
        "&count=30&sortBy=CREATED",
    );
    for (const type of ["share", "ugcPost"]) {
      const group = elements.filter(
        (p) =>
          p.id.startsWith("urn:li:" + type + ":") &&
          p.lifecycleState === "PUBLISHED",
      );
      if (!group.length) continue;
      const list = group.map((p) => encodeURIComponent(p.id)).join(",");
      const stats = await api(
        "organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=" +
          encodeURIComponent(org) +
          "&" +
          type +
          "s=List(" +
          list +
          ")",
      );
      for (const p of group) {
        const s = stats.elements.find(
          (x) => x[type] === p.id || x.share === p.id,
        )?.totalShareStatistics;
        add(
          p.id,
          p.commentary,
          p.publishedAt ?? p.createdAt,
          s?.impressionCount,
          s?.likeCount,
          s?.commentCount,
          "https://www.linkedin.com/feed/update/" + p.id + "/",
        );
      }
    }
  }
  posts = [...new Map(posts.map((p) => [p.id, p])).values()].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  if (!posts.some((p) => p.views != null))
    throw Error(
      "No accessible posts with " +
        metric.toLowerCase() +
        ". Check insights access or upload a CSV.",
    );
  return {
    name,
    handle,
    platform,
    metric,
    posts,
    source: "API",
    retrieved: new Date().toISOString(),
  };
}
