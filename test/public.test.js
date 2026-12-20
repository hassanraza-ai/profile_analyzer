import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePublic, publicReport } from "../src/public.js";
import { profile } from "../src/profiles.js";

const doc = (title, body) =>
  "<html><head><title>" +
  title +
  "</title></head><body>" +
  body +
  "</body></html>";
const fakeUrl = "https://www.linkedin.com/in/writer";
const linked = (items) =>
  doc(
    "Writer | LinkedIn",
    '<script type="application/ld+json">' +
      JSON.stringify({ "@graph": items }) +
      "</script>",
  );
test("public X parses owner metrics while excluding other authors, quote posts and duplicate cards", () => {
  const item =
    '<article><a href="/acct/status/2130037478379663637">Dec 7</a><div lang="en">My post</div><article><div lang="en">Quote</div><div aria-label="10 views"></div></article><div aria-label="0 replies, 5 reposts, 85 likes, 4 bookmarks, 1220 views"></div></article>';
  const r = parsePublic(
    profile("twitter.com/Acct?tracking=metadata"),
    doc("Account (@acct) / X", item + item + item.replace("/acct/", "/other/")),
  );
  assert.equal(r.posts.length, 1);
  assert.deepEqual(
    [r.posts[0].title, r.posts[0].comments, r.posts[0].likes, r.posts[0].views],
    ["My post", 0, 85, 1220],
  );
  assert.equal(r.url, "https://x.com/Acct");
});
test("public X falls back to likes only when no views are present", () => {
  const r = parsePublic(
    profile("x.com/t"),
    doc(
      "T (@t) / X",
      '<article><a href="/t/status/22">Date</a><span lang="en">Test</span><div aria-label="43 likes"></div></article>',
    ),
  );
  assert.equal(r.metric, "Likes");
  assert.equal(r.posts[0].views, 43);
  assert.equal(r.posts[0].date, null);
});
test("LinkedIn excludes unrelated posts, keeps dates, and treats likes as reactions rather than impressions", () => {
  const n = {
    "@type": "DiscussionForumPosting",
    text: "A title",
    url: "https://www.linkedin.com/posts/writer_one-activity-1234-abc",
    author: { url: fakeUrl },
    datePublished: "2026-01-01T00:00:00Z",
    interactionStatistic: {
      interactionType: "http://schema.org/LikeAction",
      userInteractionCount: 83,
    },
  };
  const r = parsePublic(
    profile(fakeUrl),
    linked([
      { "@type": "Person", url: fakeUrl, name: "Writer" },
      n,
      {
        ...n,
        url: n.url + "other",
        author: { url: "https://www.linkedin.com/in/other" },
      },
    ]),
  );
  assert.equal(r.posts.length, 1);
  assert.equal(r.metric, "Reactions");
  assert.equal(r.posts[0].date, "2026-01-01T00:00:00.000Z");
  assert.equal(r.posts[0].views, 83);
  assert.equal(r.posts[0].likes, null);
});
test("regional LinkedIn profiles canonicalize without forwarding parameters", () => {
  const r = parsePublic(
    profile("fr.linkedin.com/company/brand?foo=secret"),
    linked([
      {
        "@type": "Organization",
        url: "https://www.linkedin.com/company/brand",
        name: "Brand",
      },
      {
        "@type": "SocialMediaPosting",
        url: "https://www.linkedin.com/posts/brand_post",
        text: "Launch",
        author: { url: "https://www.linkedin.com/company/brand" },
      },
    ]),
  );
  assert.equal(r.name, "Brand");
  assert.equal(r.posts[0].views, null);
  assert.equal(r.url, "https://www.linkedin.com/company/brand/");
});
test("YouTube accepts approximate views and does not invent an exact date", () => {
  const r = parsePublic(
    profile("youtube.com/@brand"),
    doc(
      "Brand - YouTube",
      '<div><h3><a href="/watch?v=abcdefghijk">A test</a></h3><span aria-label="1.2 million views">1.2M</span>3d ago</div>',
    ),
  );
  assert.equal(r.posts[0].views, 1200000);
  assert.equal(r.posts[0].date, null);
});
test("public profile summaries preserve account counts without synthetic posts", () => {
  const r = parsePublic(
    profile("facebook.com/abc"),
    doc(
      "ABC",
      '<meta property="og:title" content="ABC"><meta property="og:description" content="ABC. 1,234 followers">',
    ),
  );
  assert.equal(r.stats.Followers, "1,234");
  assert.equal(r.posts.length, 0);
});
test("browser lookup needs no credentials, strips tracking fields and reports inaccessible profiles", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls.push(url);
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.referrerPolicy, "no-referrer");
    assert.equal(opts.headers.Authorization, undefined);
    return new Response("", { status: 429 });
  });
  await assert.rejects(
    publicReport(profile("x.com/a?s=secret"), new AbortController().signal),
    /No public data/,
  );
  assert.ok(calls.length > 0 && calls.every((url) => !url.includes("secret")));
});
test("summary fallback does not relabel unrelated account data", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("fxtwitter")
      ? Response.json({ user: { screen_name: "someone_else", followers: 30 } })
      : new Response("", { status: 503 }),
  );
  await assert.rejects(
    publicReport(profile("x.com/a"), new AbortController().signal),
    /No public data/,
  );
});
