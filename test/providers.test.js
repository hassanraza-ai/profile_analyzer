import test from "node:test";
import assert from "node:assert/strict";
import { profile } from "../src/profiles.js";
import { analyze } from "../providers.js";

function mock(...items) {
  return async (url, options) => {
    assert.equal(url.protocol, "https:");
    assert.equal(options.redirect, "error");
    const item = items.shift();
    return Response.json(
      typeof item === "function" ? item(url, options) : item,
    );
  };
}
const date = "2025-05-26T04:30:00Z";
test("allowlisted hosts and profile selectors", () => {
  assert.equal(profile("youtube.com/@creator/videos").kind, "forHandle");
  assert.equal(profile("youtube.com/channel/UCabc").kind, "id");
  assert.equal(profile("https://twitter.com/acct?s=3").platform, "X");
  for (const path of [
    "youtube.com.invalid/@creator",
    "x.com/account/status/3",
    "http://127.0.0.1",
    "instagram.com/p/a",
    "https://facebook.com@x.com/path",
    "youtube.com/watch?v=value",
  ])
    assert.throws(() => profile(path));
});
test("reports missing credentials and personal profiles without requesting data", async () => {
  await assert.rejects(analyze("x.com/nobody", {}), /X_BEARER_TOKEN/);
  await assert.rejects(analyze("linkedin.com/in/person", {}), /CSV/);
});
test("YouTube follows playlist pagination, deduplicates ids and preserves disabled comments", async () => {
  const video = {
    id: "ABC",
    snippet: { title: "Today", publishedAt: date },
    statistics: { viewCount: "123", likeCount: "0" },
  };
  const item = { contentDetails: { videoId: "ABC" } };
  const r = await analyze(
    "youtube.com/@creator",
    { YOUTUBE_API_KEY: "test" },
    mock(
      {
        items: [
          {
            snippet: { title: "Creator" },
            contentDetails: { relatedPlaylists: { uploads: "PL" } },
          },
        ],
      },
      { items: [item], nextPageToken: "page2" },
      { items: [video] },
      (url) => {
        assert.equal(url.searchParams.get("pageToken"), "page2");
        return { items: [item] };
      },
      { items: [video] },
    ),
  );
  assert.equal(r.posts.length, 1);
  assert.equal(r.posts[0].views, 123);
  assert.equal(r.posts[0].likes, 0);
  assert.equal(r.posts[0].comments, null);
});
test("X distinguishes impressions", async () => {
  const r = await analyze(
    "x.com/creator",
    { X_BEARER_TOKEN: "test" },
    mock(
      { data: { id: "1", name: "A" } },
      {
        data: [
          {
            id: "2",
            text: "t",
            created_at: date,
            public_metrics: { impression_count: 700 },
          },
        ],
      },
    ),
  );
  assert.equal(r.metric, "Impressions");
  assert.equal(r.posts[0].views, 700);
});
test("Instagram and Facebook link to authorized profile only", async () => {
  await assert.rejects(
    analyze(
      "instagram.com/a",
      { INSTAGRAM_TOKEN: "test" },
      mock({ username: "other" }),
    ),
    /does not match/,
  );
  const r = await analyze(
    "instagram.com/a",
    { INSTAGRAM_TOKEN: "test" },
    mock(
      { username: "a" },
      { data: [{ id: "1", timestamp: date, caption: "Hello" }] },
      { data: [{ values: [{ value: 14 }] }] },
    ),
  );
  assert.equal(r.posts[0].views, 14);
  const fb = await analyze(
    "facebook.com/test",
    { FACEBOOK_PAGE_TOKEN: "test" },
    mock(
      { username: "test" },
      {
        data: [
          {
            id: "p",
            created_time: date,
            message: "Hey",
            likes: { summary: { total_count: 4 } },
          },
        ],
      },
      { data: [{ values: [{ value: 87 }] }] },
    ),
  );
  assert.equal(fb.posts[0].likes, 4);
  assert.equal(fb.posts[0].views, 87);
});
test("LinkedIn share and UGC statistics join by URN", async () => {
  const items = ["urn:li:share:1", "urn:li:ugcPost:2"].map((id) => ({
    id,
    lifecycleState: "PUBLISHED",
    createdAt: Date.parse(date),
    commentary: "content",
  }));
  const r = await analyze(
    "linkedin.com/company/test",
    {
      LINKEDIN_TOKEN: "api",
      LINKEDIN_ORG_ID: "41",
      LINKEDIN_VERSION: "202606",
      LINKEDIN_SLUG: "test",
    },
    mock(
      { elements: items },
      ...["share", "ugcPost"].map((key, i) => ({
        elements: [
          {
            [key]: items[i].id,
            totalShareStatistics: { impressionCount: i + 1 },
          },
        ],
      })),
    ),
  );
  assert.deepEqual(
    r.posts.map((p) => p.views),
    [1, 2],
  );
});
test("TikTok creator videos", async () => {
  const r = await analyze(
    "tiktok.com/@t",
    { TIKTOK_TOKEN: "test" },
    mock(
      { data: { user: { username: "t", display_name: "Test" } } },
      {
        data: {
          videos: [
            { id: "4", title: "Post", create_time: 123400, view_count: 500 },
          ],
        },
      },
    ),
  );
  assert.equal(r.posts[0].views, 500);
});
test("Bluesky filters reposts and uses likes", async () => {
  const post = {
    uri: "at://abc",
    author: { handle: "bsky.app" },
    record: { text: "Hi", createdAt: date },
    likeCount: 10,
  };
  const r = await analyze(
    "bsky.app/profile/bsky.app",
    {},
    mock({
      feed: [{ post }, { reason: {}, post: { ...post, uri: "at://def" } }],
    }),
  );
  assert.equal(r.metric, "Likes");
  assert.equal(r.posts.length, 1);
});
