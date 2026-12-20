import { test } from "node:test";
import assert from "node:assert/strict";
import { startHistory, toggleHistory, advanceHistory } from "../src/history.js";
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
test("X automatically advances posts, replies and media without repeating or mixing records", async (t) => {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.credentials, "omit");
    urls.push(url);
    if (url.endsWith("/with_replies"))
      return new Response(
        timeline(card("2") + card("3"), "/writer/with_replies?cursor=older"),
      );
    if (url.endsWith("/media"))
      return new Response(
        timeline(card("4", ""), "/writer/media?view=timeline&cursor=images"),
      );
    if (url.includes("view=timeline"))
      return new Response(timeline(card("4", "50") + card("5"), ""));
    if (url.endsWith("older")) return new Response(timeline(card("6"), ""));
    return new Response(timeline(card("1") + card("2")));
  });
  const signal = new AbortController().signal;
  let r = startHistory(
    parsePublic(profile("x.com/Writer"), timeline(card("1"))),
  );
  const paused = toggleHistory(r);
  assert.equal(await advanceHistory(paused, signal), paused);
  r = toggleHistory(paused);
  for (let i = 0; r.scan.queue.length && i < 12; i++)
    r = await advanceHistory(r, signal);
  assert.equal(r.scan.queue.length, 0);
  assert.equal(urls.length, 5);
  assert.equal(r.includesReplies, true);
  assert.equal(r.scan.duplicates, 3);
  assert.equal(r.posts.find((p) => p.id === "4").views, 50);
  assert.deepEqual(r.posts.map((p) => p.id).sort(), [
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
  ]);
});
test("X accepts only cursors scoped to the requested account", () => {
  for (const link of [
    "/other?cursor=a",
    "https://example.org",
    "/writer?cursor=x&extra=y",
    "/writer/path?cursor=bad",
  ]) {
    const r = parsePublic(profile("x.com/writer"), timeline(card("1"), link));
    assert.equal(r.cursor, undefined);
  }
});
test("no old post limits apply to public history, and a repeated cursor ends its feed", async (t) => {
  const signal = new AbortController().signal;
  let count = 0;
  const page = () => Array.from({ length: 110 }, () => card(++count)).join("");
  let r = startHistory(
    parsePublic(
      profile("x.com/writer"),
      timeline(page(), "/writer?cursor=110"),
    ),
  );
  t.mock.method(globalThis, "fetch", async (url) => {
    if (!url.includes("cursor=")) return new Response(timeline("", ""));
    const batch = page();
    return new Response(
      timeline(batch, "/writer?cursor=" + Math.min(count, 550)),
    );
  });
  for (let i = 0; i < 10 && r.scan.queue.length; i++)
    r = await advanceHistory(r, signal);
  assert.equal(r.posts.length, 660);
  assert.equal(r.scan.queue.length, 0);
  assert.match(r.scan.notes.join(" "), /repeated/);
});
test("a rate limit retains the cursor and existing rows, then pauses on a second 429", async (t) => {
  const signal = new AbortController().signal;
  const r = startHistory(
    parsePublic(profile("x.com/writer"), timeline(card("1"))),
  );
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response("", { status: 429, headers: { "retry-after": "120" } }),
  );
  const before = Date.now();
  const a = await advanceHistory(r, signal);
  assert.ok(a.scan.nextAt >= before + 120000);
  assert.equal(a.scan.queue[0].link, r.scan.queue[0].link);
  const b = await advanceHistory(a, signal);
  assert.equal(b.scan.paused, true);
  assert.deepEqual(b.posts, r.posts);
});
test("LinkedIn follows same-profile public pages, ignores untrusted links and merges by ID", async (t) => {
  const target = profile("linkedin.com/company/brand");
  const owner = "https://www.linkedin.com/company/brand/";
  const page = (id, href) =>
    linked([
      { "@type": "Organization", name: "Brand", url: owner },
      {
        "@type": "SocialMediaPosting",
        url: "https://www.linkedin.com/posts/brand-activity-" + id + "-ab",
        text: "Post " + id,
        author: { url: owner },
        interactionStatistic: {
          interactionType: "LikeAction",
          userInteractionCount: 40,
        },
      },
    ]).replace(
      "</body>",
      '<a rel="next" href="' +
        href +
        '"></a><a rel="next" href="https://example.com/?page=3"></a><a rel="next" href="/company/other/posts/?page=4"></a></body>',
    );
  let r = startHistory(
    parsePublic(target, page(1, "/company/brand/posts/?page=2&secret=no")),
  );
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    seen.push(url);
    return new Response(
      page(url.includes("?page=2") ? 2 : 1, "/company/brand/posts/?page=2"),
    );
  });
  for (let i = 0; i < 6 && r.scan.queue.length; i++)
    r = await advanceHistory(r, new AbortController().signal);
  assert.equal(seen.length, 2);
  assert.ok(
    seen.every(
      (url) =>
        url.startsWith("https://r.jina.ai/" + owner) && !url.includes("secret"),
    ),
  );
  assert.equal(r.posts.length, 2);
  assert.equal(r.scan.duplicates, 1);
});
test("a referenced LinkedIn article must verify the same byline before being counted", async (t) => {
  const target = profile(fakeUrl),
    url = "https://www.linkedin.com/pulse/first-post";
  const article = (link, author = fakeUrl) => ({
    "@type": "Article",
    url: link,
    headline: "A headline",
    author: { url: author, name: "Writer" },
    interactionStatistic: {
      interactionType: "LikeAction",
      userInteractionCount: 7,
    },
  });
  const seed = linked([
    { "@type": "Person", url: fakeUrl, name: "Writer" },
    article(url),
  ]);
  let r = startHistory(parsePublic(target, seed));
  const next = (link) =>
    '<div class="main-article-card"><a href="' + link + '"></a></div>';
  const more =
    '<section class="stacked-articles"><h2>More articles by Writer</h2>' +
    next(url + "-extra") +
    next(url + "-wrong") +
    next("https://example.org/pulse/external") +
    "</section>";
  const urls = [];
  t.mock.method(globalThis, "fetch", async (path) => {
    urls.push(path);
    const link = path.slice("https://r.jina.ai/".length);
    if (!link.includes("/pulse/")) return new Response("<html></html>");
    return new Response(
      linked([
        article(link, link.endsWith("wrong") ? fakeUrl + "2" : fakeUrl),
      ]).replace("</body>", more + "</body>"),
    );
  });
  for (let i = 0; i < 10 && r.scan.queue.length; i++)
    r = await advanceHistory(r, new AbortController().signal);
  assert.equal(r.posts.length, 2);
  assert.equal(r.posts[1].url, url + "-extra");
  assert.equal(r.scan.queue.length, 0);
  assert.ok(urls.every((h) => !h.includes("example.org")));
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
test("a recovered full X feed replaces a likes-only outcome without mixing units", async (t) => {
  const old = {
    ...parsePublic(profile("x.com/writer"), ""),
    metric: "Likes",
    recent: true,
    posts: [{ id: "14", views: 13, likes: 13, title: "Earlier" }],
  };
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(timeline(card("24"), "/writer?cursor=next")),
  );
  const r = await advanceHistory(
    startHistory(old),
    new AbortController().signal,
  );
  assert.equal(r.metric, "Views");
  assert.equal(r.posts[0].views, null);
  assert.equal(r.posts[0].likes, 13);
  assert.equal(r.posts[1].views, 1234);
  assert.ok(r.scan.queue.some((job) => job.link === "next"));
});
test("empty but changing X cursors are deferred without losing the next page", async (t) => {
  let r = startHistory(
    parsePublic(profile("x.com/writer"), timeline(card("1"))),
  );
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (!url.includes("cursor=")) return new Response(timeline("", ""));
    calls++;
    return new Response(
      calls === 4
        ? timeline(card("19"), "")
        : timeline("", "/writer?cursor=page" + calls),
    );
  });
  for (let i = 0; i < 10 && r.scan.queue.length; i++)
    r = await advanceHistory(r, new AbortController().signal);
  assert.equal(calls, 3);
  assert.equal(r.scan.deferred.length, 1);
  r = await advanceHistory(toggleHistory(r), new AbortController().signal);
  assert.equal(r.posts.length, 2);
});
