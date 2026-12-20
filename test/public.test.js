import { test } from "node:test";
import assert from "node:assert/strict";
import { moreX, parsePublic, publicReport } from "../src/public.js";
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

function timeline(cards, next = "/writer?cursor=token%3D") {
  return doc(
    "Timeline",
    `<a class="profile-card-username">@writer</a>
      <span class="profile-card-fullname">Writer</span>
      ${cards}
      <div class="show-more"><a href="${next}">Older</a></div>`,
  );
}
function card(id, views = "1,234") {
  return `<div class="timeline-item" data-username="writer">
    <a class="tweet-link" href="/writer/status/${id}#m"></a>
    <div class="tweet-body">
      <div class="tweet-content">Original post <a href="https://example.org">link</a></div>
      <div class="quote"><div class="tweet-content">Quoted words</div>
        <div class="tweet-stats"><span class="tweet-stat"><i class="icon-views"></i>999</span></div>
      </div>
      <div class="tweet-stats">
        <span class="tweet-stat"><i class="icon-views"></i>${views}</span>
        <span class="tweet-stat"><i class="icon-heart"></i></span>
        <span class="tweet-stat"><i class="icon-comment"></i>0</span>
      </div>
    </div>
  </div>`;
}
test("X timeline matches the profile, author and link and counts only the outer post", () => {
  const id = "1900000000000000000";
  const html = timeline(
    card(id) +
      card(id) +
      card("2", "") +
      card("3").replace('data-username="writer"', 'data-username="other"') +
      card("4").replace("/writer/", "/other/") +
      card("5").replace('class="quote"', 'class="retweet-header"'),
  );
  const r = parsePublic(profile("http://x.com/Writer"), html);
  assert.equal(r.posts.length, 2);
  const post = r.posts[0];
  assert.equal(post.id, id);
  assert.equal(post.title, "Original post");
  assert.equal(post.url, "https://x.com/writer/status/" + id);
  assert.equal(post.views, 1234);
  assert.equal(post.likes, null);
  assert.equal(post.comments, 0);
  assert.match(post.date, /^2025-03-/);
  assert.equal(r.posts[1].views, null);
  assert.equal(parsePublic(profile("x.com/another"), html).posts.length, 0);
});
test("X loads older posts and optional replies with no credentials or repeated posts", async (t) => {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    urls.push(url);
    assert.equal(options.credentials, "omit");
    assert.equal(options.headers.Authorization, undefined);
    const cards = [card("1"), card("1") + card("2"), card("2") + card("3")];
    return new Response(timeline(cards[urls.length - 1]));
  });
  const signal = new AbortController().signal;
  const first = await publicReport(
    profile("http://x.com/writer?s=secret"),
    signal,
  );
  const older = await moreX(first, signal);
  const replies = await moreX(older, signal, true);
  const base = "https://r.jina.ai/https://www.xitter.cf/writer";
  assert.deepEqual(urls, [
    base,
    base + "?cursor=token%3D",
    base + "/with_replies",
  ]);
  assert.equal(first.posts.length, 1);
  assert.equal(older.cursor, null);
  assert.equal(replies.includesReplies, true);
  assert.deepEqual(
    replies.posts.map((p) => p.id),
    ["1", "2", "3"],
  );
});
test("X rejects unrelated cursors and empty pages without modifying the current report", async (t) => {
  const signal = new AbortController().signal;
  const target = profile("twitter.com/writer");
  for (const link of [
    "/other?cursor=a",
    "https://example.org",
    "/writer?cursor=x&extra=y",
  ]) {
    const r = parsePublic(target, timeline(card("1"), link));
    assert.equal(r.cursor, undefined);
    await assert.rejects(moreX(r, signal), /No more/);
  }
  const r = parsePublic(target, timeline(card("1")));
  t.mock.method(globalThis, "fetch", async () => new Response(timeline("")));
  await assert.rejects(moreX(r, signal), /No additional/);
  assert.equal(r.posts.length, 1);
  assert.equal(r.cursor, "token%3D");
});

test("LinkedIn counts only the outer activity and ignores quoted or reposted cards", () => {
  const card = (author, id, body) => `<div class="profile-activity-card">
   <a href="https://www.linkedin.com/in/${author}" data-tracking-control-name="publisher-author-card"></a>
   <a href="https://www.linkedin.com/posts/${author}_text-activity-${id}-abc"></a>
   <div class="see-more-text">Update ${id}</div>
   ${body}
 </div>`;
  const other = card(
    "someone",
    2,
    '<a data-num-reactions="1435" data-num-comments="83"></a>',
  );
  const html = doc(
    "Writer | LinkedIn",
    card(
      "writer",
      1,
      other + '<a data-num-comments="0" data-num-reactions="5"></a>',
    ) + other,
  );
  const r = parsePublic(profile(fakeUrl), html);
  assert.equal(r.posts.length, 1);
  assert.equal(r.posts[0].title, "Update 1");
  assert.equal(r.posts[0].views, 5);
  assert.equal(r.posts[0].comments, 0);
  assert.equal(r.posts[0].date, null);
});
test("LinkedIn falls back to visible per-post counts when JSON-LD lacks metrics", () => {
  const url = "https://www.linkedin.com/posts/writer_example-activity-100-abc";
  const html = linked([
    {
      "@type": "DiscussionForumPosting",
      url,
      author: [{ url: fakeUrl }],
      text: "Full post",
      datePublished: "2025-01-01T00:00:00Z",
    },
  ]).replace(
    "</body>",
    `<div class="profile-activity-card"><a data-tracking-control-name="publisher-author-card" href="${fakeUrl}"></a><a href="${url}?trk=test"></a><div class="see-more-text">Preview</div><a data-num-reactions="256"></a></div></body>`,
  );
  const r = parsePublic(profile(fakeUrl), html);
  assert.equal(r.posts.length, 1);
  assert.equal(r.posts[0].title, "Full post");
  assert.equal(r.posts[0].views, 256);
  assert.equal(r.posts[0].comments, null);
});
test("LinkedIn summary after a rate limit explains missing posts and preserves the proper metric", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("microlink")
      ? Response.json({
          data: {
            url: fakeUrl,
            title: "Writer | LinkedIn",
            description: "Writer bio",
          },
        })
      : new Response("", { status: 429 }),
  );
  const r = await publicReport(profile(fakeUrl), new AbortController().signal);
  assert.equal(r.via, "Microlink");
  assert.equal(r.posts.length, 0);
  assert.equal(r.metric, "Reactions");
  assert.match(r.issues.join(" "), /429/);
});
test("LinkedIn mismatched public profile contributes no activity", () => {
  const html = doc(
    "Unknown | LinkedIn",
    '<link rel="canonical" href="https://www.linkedin.com/in/other"><meta property="og:description" content="Somebody else">',
  );
  const r = parsePublic(profile(fakeUrl), html);
  assert.equal(r.name, null);
  assert.equal(r.posts.length, 0);
});
