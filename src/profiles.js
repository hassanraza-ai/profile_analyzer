export const sources = {
  YouTube: [
    "YOUTUBE_API_KEY",
    "Public channel handles, /channel/ IDs or legacy /user/ names. Up to 500 recent uploads.",
  ],
  X: [
    "X_BEARER_TOKEN",
    "Public timelines, excluding replies and reposts. Up to 100 posts with impressions. API usage may incur charges.",
  ],
  Instagram: [
    "INSTAGRAM_TOKEN",
    "Connected professional account with Instagram Login and insights permission. Up to 25 media items.",
  ],
  Facebook: [
    "FACEBOOK_PAGE_TOKEN",
    "Connected Page with posts and insights permission. Up to 25 posts.",
  ],
  LinkedIn: [
    "LINKEDIN_TOKEN LINKEDIN_VERSION LINKEDIN_ORG_ID LINKEDIN_SLUG",
    "Connected organization with posts and reporting access. Up to 30 posts with impressions. Personal profiles use public snapshots.",
  ],
  TikTok: [
    "TIKTOK_TOKEN",
    "Authorized creator with profile and video list access. Up to 20 public videos.",
  ],
  Bluesky: [
    "",
    "Public accounts. Up to 100 recent feed entries, excluding reposts and replies. Uses likes because view counts are unavailable.",
  ],
};
export function profile(input) {
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(input) ? input : "https://" + input);
  } catch {}
  if (!u || u.username || u.password || u.port || !/^https?:$/.test(u.protocol))
    throw Error("Enter a social profile URL, such as youtube.com/@creator.");
  const host = u.hostname.replace(/^(www|m|mobile)\./, "");
  const [a, b, c, ...rest] = u.pathname
    .split("/")
    .filter(Boolean)
    .map(decodeURIComponent);
  let platform, id, kind;
  if (host === "youtube.com") {
    platform = "YouTube";
    if (a?.startsWith("@")) {
      id = a.slice(1);
      kind = "forHandle";
    }
    if (["user", "channel"].includes(a)) {
      id = b;
      kind = a === "user" ? "forUsername" : "id";
    }
  } else if (["twitter.com", "x.com"].includes(host)) {
    platform = "X";
    if (
      !b &&
      !["home", "explore", "i", "search", "messages", "settings"].includes(a)
    )
      id = a;
  } else if (host === "instagram.com") {
    platform = "Instagram";
    if (
      !b &&
      !["p", "reel", "reels", "explore", "stories", "accounts"].includes(a)
    )
      id = a;
  } else if (host === "facebook.com") {
    platform = "Facebook";
    if (!b) id = a === "profile.php" ? u.searchParams.get("id") : a;
  } else if (/^(?:[a-z]{2}\.)?linkedin\.com$/.test(host)) {
    platform = "LinkedIn";
    if (["company", "in"].includes(a)) {
      kind = a;
      id = b;
    }
  } else if (host === "tiktok.com" && !b && a?.startsWith("@")) {
    platform = "TikTok";
    id = a.slice(1);
  } else if (host === "bsky.app" && a === "profile" && !c) {
    platform = "Bluesky";
    id = b;
  } else
    throw Error(
      "Use a YouTube, X, Instagram, Facebook, LinkedIn, TikTok or Bluesky profile link.",
    );
  if (
    !id ||
    rest.length ||
    !/^[\p{L}\p{M}\p{N}_.:-]{1,120}$/u.test(id) ||
    /^\.+$/.test(id)
  )
    throw Error(
      "Use a profile link, such as youtube.com/@creator, instead of an individual post.",
    );
  return { platform, id, kind };
}
