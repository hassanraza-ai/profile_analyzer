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
  assert.equal(profile("linkedin.com/company/example/posts/").kind, "company");
  assert.equal(
    profile("uk.linkedin.com/in/someone/recent-activity/all/").id,
    "someone",
  );
  assert.equal(profile("mobile.twitter.com/@Writer/with_replies").id, "Writer");
  assert.equal(profile("https://twitter.com/acct?s=3").platform, "X");
  for (const path of [
    "youtube.com/@creator",
    "linkedin.com.invalid/in/example",
    "linkedin.com/in/test/extra",
    "linkedin.com/company/one/two/three",
    "linkedin.com/posts/author-update",
    "linkedin.com/in/name%2Fmore",
    "x.com/thishandleisfartoolong",
    "x.com/home",
    "bsky.app/profile/name.com",
    "facebook.com/test",
    "tiktok.com/@creator",
    "instagram.com/example",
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
  await assert.rejects(analyze("linkedin.com/in/person", {}), /public lookup/);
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
