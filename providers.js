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
      "LinkedIn personal profiles require a CSV export. Use a company URL for an authorized organization.",
    );
  if (!configured(platform, env))
    throw Error(
      platform +
        " is not connected. Set " +
        sources[platform][0] +
        " on the server or import a CSV for this profile.",
    );
  const signal = AbortSignal.timeout(35000);
  async function get(url, params = {}, headers = {}, body) {
    const u = new URL(url);
    for (const [key, val] of Object.entries(params))
      if (val != null) u.searchParams.set(key, val);
    let res;
    try {
      res = await request(u, {
        headers,
        signal,
        redirect: "error",
        ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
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
    metric = "Views",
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
  if (platform === "YouTube") {
    const api = (path, params) =>
      get("https://www.googleapis.com/youtube/v3/" + path, params, {
        "X-Goog-Api-Key": env.YOUTUBE_API_KEY,
      });
    const ch = (
      await api("channels", { part: "snippet,contentDetails", [kind]: id })
    ).items?.[0];
    if (!ch)
      throw Error("No matching channel. Check the handle or channel ID.");
    name = ch.snippet.title;
    handle = ch.snippet.customUrl?.replace(/^@/, "") || id;
    let pageToken;
    for (let i = 0; i < 10; i++) {
      const page = await api("playlistItems", {
        part: "contentDetails",
        playlistId: ch.contentDetails.relatedPlaylists.uploads,
        maxResults: 50,
        pageToken,
      });
      const ids = page.items.map((v) => v.contentDetails.videoId);
      if (!ids.length) break;
      const videos = await api("videos", {
        part: "snippet,statistics",
        id: ids.join(","),
      });
      for (const v of videos.items)
        add(
          v.id,
          v.snippet.title,
          v.snippet.publishedAt,
          v.statistics?.viewCount,
          v.statistics?.likeCount,
          v.statistics?.commentCount,
          "https://youtu.be/" + v.id,
        );
      pageToken = page.nextPageToken;
      if (!pageToken) break;
    }
  } else if (platform === "Bluesky") {
    metric = "Likes";
    const { feed } = await get(
      "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed",
      { actor: id, limit: 100, filter: "posts_no_replies" },
    );
    for (const { post: p, reason } of feed) {
      if (reason || p.record.reply) continue;
      handle = p.author.handle;
      name = p.author.displayName || handle;
      add(
        p.uri,
        p.record.text,
        p.record.createdAt,
        p.likeCount,
        p.likeCount,
        p.replyCount,
        "https://bsky.app/profile/" +
          handle +
          "/post/" +
          p.uri.split("/").pop(),
      );
    }
  } else if (platform === "X") {
    metric = "Impressions";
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
  } else if (platform === "TikTok") {
    const api = (path, fields, body) =>
      get(
        "https://open.tiktokapis.com/v2/" + path + "/",
        { fields },
        { ...auth(env.TIKTOK_TOKEN), "Content-Type": "application/json" },
        body,
      );
    const { user } = (await api("user/info", "username,display_name")).data;
    check(same(user.username, id));
    name = user.display_name;
    const videos = (
      await api(
        "video/list",
        "id,title,video_description,create_time,view_count,like_count,comment_count,share_url",
        { max_count: 20 },
      )
    ).data.videos;
    for (const v of videos)
      add(
        v.id,
        v.title || v.video_description,
        v.create_time * 1000,
        v.view_count,
        v.like_count,
        v.comment_count,
        v.share_url,
      );
  } else if (["Instagram", "Facebook"].includes(platform)) {
    const ig = platform === "Instagram";
    const api = (path, params) =>
      get(
        (ig ? "https://graph.instagram.com/" : "https://graph.facebook.com/") +
          (env.META_VERSION || "v24.0") +
          "/" +
          path,
        params,
        auth(ig ? env.INSTAGRAM_TOKEN : env.FACEBOOK_PAGE_TOKEN),
      );
    const user = await api("me", {
      fields: ig ? "username,name" : "id,name,username",
    });
    check(same(user.username, id) || (!ig && user.id === id));
    name = user.name || id;
    const fields = ig
      ? "id,caption,timestamp,like_count,comments_count,permalink"
      : "id,message,created_time,likes.limit(0).summary(true),comments.limit(0).summary(true),permalink_url";
    const { data } = await api(ig ? "me/media" : "me/posts", {
      fields,
      limit: 25,
    });
    for (let i = 0; i < data.length; i += 5) {
      await Promise.all(
        data.slice(i, i + 5).map(async (p) => {
          const stats = await api(p.id + "/insights", {
            metric: ig ? "views" : "post_media_view",
          }).catch(() => null);
          const count =
            stats?.data?.[0]?.values?.[0]?.value ??
            stats?.data?.[0]?.total_value?.value;
          add(
            p.id,
            p.caption ?? p.message,
            p.timestamp ?? p.created_time,
            count,
            p.like_count ?? p.likes?.summary?.total_count,
            p.comments_count ?? p.comments?.summary?.total_count,
            p.permalink ?? p.permalink_url,
          );
        }),
      );
    }
  } else if (platform === "LinkedIn") {
    if (
      !/^[0-9]+$/.test(env.LINKEDIN_ORG_ID) ||
      !/^[0-9]{6}$/.test(env.LINKEDIN_VERSION)
    )
      throw Error("Use a numeric LinkedIn organization ID and YYYYMM version.");
    check(same(env.LINKEDIN_SLUG, id) || id === env.LINKEDIN_ORG_ID);
    metric = "Impressions";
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
