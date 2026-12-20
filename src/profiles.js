export const sources = {
  X: [
    "X_BEARER_TOKEN",
    "Up to 100 original posts with impressions, excluding replies and reposts. Requires access to the X API.",
  ],
  LinkedIn: [
    "LINKEDIN_TOKEN LINKEDIN_VERSION LINKEDIN_ORG_ID LINKEDIN_SLUG",
    "Up to 30 posts with impressions for the connected organization. Personal profiles use public data.",
  ],
};
const invalid =
  "Paste an X (Twitter) profile or a LinkedIn person or company URL.";
const reserved = new Set([
  "home",
  "explore",
  "i",
  "search",
  "messages",
  "settings",
  "notifications",
  "compose",
  "intent",
  "login",
  "signup",
  "share",
  "hashtag",
  "tos",
  "privacy",
  "jobs",
]);
export function profile(input) {
  let url, path;
  try {
    const raw = input.trim();
    url = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
    path = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    throw Error(invalid);
  }
  if (
    url.username ||
    url.password ||
    url.port ||
    !/^https?:$/.test(url.protocol)
  )
    throw Error(invalid);
  const host = url.hostname.replace(/^(www|m|mobile)\./, "");
  if (["twitter.com", "x.com"].includes(host)) {
    const id = path[0]?.replace(/^@/, "");
    if (
      !id ||
      !/^\w{1,15}$/.test(id) ||
      reserved.has(id.toLowerCase()) ||
      path.length > 2 ||
      (path.length === 2 &&
        !["with_replies", "media", "highlights"].includes(path[1]))
    )
      throw Error(
        "Use an X profile link such as x.com/NASA. Individual posts and search pages are unsupported.",
      );
    return { platform: "X", id, kind: undefined };
  }
  if (/^(?:[a-z]{2}\.)?linkedin\.com$/.test(host)) {
    const [kind, id, ...rest] = path;
    const section = rest.join("/");
    const allowed =
      kind === "in"
        ? [
            "",
            "recent-activity",
            "recent-activity/all",
            "recent-activity/posts",
            "recent-activity/articles",
          ]
        : ["", "about", "posts", "people", "jobs", "life"];
    if (
      !["company", "in"].includes(kind) ||
      !id ||
      !/^[\p{L}\p{N}\p{M}_.-]{1,120}$/u.test(id) ||
      /^\.+$/.test(id) ||
      !allowed.includes(section)
    )
      throw Error(
        "Use a LinkedIn profile such as linkedin.com/in/satyanadella or a company page such as linkedin.com/company/openai.",
      );
    return { platform: "LinkedIn", kind, id };
  }
  throw Error(invalid);
}
