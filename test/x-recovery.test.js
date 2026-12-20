import { test } from "node:test";
import assert from "node:assert/strict";
import { profile } from "../src/profiles.js";
import { publicReport } from "../src/public.js";
import { recentPosts } from "../src/x-recovery.js";

const target = profile("http://x.com/Writer?token=discard");
const row = (id) =>
  "@writer (Writer)\nPost " +
  id +
  "\nhttps://www.xitter.cf/writer/status/" +
  id;
const payload = (items) => ({
  result: {
    content: [
      {
        type: "text",
        text: [
          "# @writer\nWriter\n\nTest account\n\n5 followers, 4 following, 10 posts\nhttps://www.xitter.cf/writer",
          "## Recent posts",
          ...items,
        ].join("\n\n"),
      },
    ],
  },
});

test("direct X feed checks profile, author, host and IDs and drops quoted text", () => {
  const feed = payload([
    row(10) +
      "\nQuoted @other: Other post\nhttps://www.xitter.cf/writer/status/88",
    row(10),
    row(11).replace("@writer", "@other"),
    row(12).replace("/writer/", "/other/"),
    row(13).replace("www.xitter.cf", "example.com"),
    row(14),
  ]);
  assert.equal(recentPosts(feed, "someone"), null);
  const { posts, stats } = recentPosts(feed, "Writer");
  assert.deepEqual(posts, [
    { title: "Post 10", id: "10" },
    { title: "Post 14", id: "14" },
  ]);
  assert.equal(stats.Followers, 5);
  assert.equal(
    recentPosts(payload(Array.from({ length: 13 }, (_, i) => row(i))), "writer")
      .posts.length,
    8,
  );
});
function service(t, handler) {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    urls.push(url);
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.referrerPolicy, "no-referrer");
    assert.equal(opts.headers.Authorization, undefined);
    assert.ok(!url.includes("discard"));
    if (url.includes("r.jina.ai")) return new Response("", { status: 429 });
    if (url === "https://www.xitter.cf/mcp") {
      const body = JSON.parse(opts.body);
      assert.equal(body.params.name, "get_profile");
      assert.deepEqual(body.params.arguments, { username: "Writer" });
      return Response.json(payload([row(1), row(2), row(3), row(4)]));
    }
    return handler(url, url.split("/").pop());
  });
  return urls;
}
test("reader outage recovers per-post views, without attributing likes or another user's counts to views", async (t) => {
  const urls = service(t, (url, id) =>
    Response.json({
      tweet: {
        id: id === "4" ? "999" : id,
        author: { screen_name: id === "2" ? "other" : "writer" },
        text: "Exact post",
        views: id === "3" ? null : 52,
        likes: 10,
        replies: 0,
      },
    }),
  );
  const r = await publicReport(target, new AbortController().signal);
  assert.equal(r.via, "Teapawt + FxTwitter");
  assert.equal(r.metric, "Views");
  assert.deepEqual(
    r.posts.map((p) => p.views),
    [52, null, null, null],
  );
  assert.equal(r.posts[0].comments, 0);
  assert.equal(r.posts[0].title, "Exact post");
  assert.equal(r.posts[1].title, "Post 2");
  assert.equal(r.posts[2].likes, 10);
  assert.match(r.issues[0], /429/);
  assert.equal(urls.length, 6);
});
test("unreachable FxTwitter falls back to clearly labeled likes, with explicit zero preserved", async (t) => {
  const urls = service(t, (url, id) => {
    if (url.includes("fxtwitter")) throw new TypeError("Network error");
    return Response.json({
      tweetID: id,
      user_screen_name: "WRITER",
      likes: Number(id) - 1,
      replies: 1,
    });
  });
  const r = await publicReport(target, new AbortController().signal);
  assert.equal(r.metric, "Likes");
  assert.equal(r.via, "Teapawt + VxTwitter");
  assert.deepEqual(
    r.posts.map((p) => p.views),
    [0, 1, 2, 3],
  );
  assert.equal(urls.filter((u) => u.includes("fxtwitter")).length, 1);
  assert.match(r.issues[1], /unreachable/);
});
test("unavailable counts leave real text with missing metrics", async (t) => {
  service(t, () => new Response("", { status: 503 }));
  const r = await publicReport(target, new AbortController().signal);
  assert.equal(r.posts.length, 4);
  assert.equal(r.posts[0].title, "Post 1");
  assert.ok(r.posts.every((p) => p.views === null && p.likes === null));
});
test("metadata-only result explains why X did not return individual posts", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("microlink"))
      return Response.json({
        data: {
          title: "Writer (@writer) on X",
          url: "https://x.com/writer",
          description: "Writer bio",
          author: "Writer",
        },
      });
    throw new TypeError("Failed to fetch");
  });
  const r = await publicReport(target, new AbortController().signal);
  assert.equal(r.via, "Microlink");
  assert.equal(r.posts.length, 0);
  assert.match(
    r.issues.join(" "),
    /Jina Reader.*unreachable.*Teapawt.*unreachable/,
  );
});
test("cancelling stops the fallback chain", async (t) => {
  const ctrl = new AbortController();
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    ctrl.abort();
    throw new TypeError("Cancelled");
  });
  await assert.rejects(publicReport(target, ctrl.signal), {
    name: "AbortError",
  });
  assert.equal(calls, 1);
});
