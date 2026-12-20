// Opt-in network smoke test. No accounts are saved and no API keys are read.
import { strict as assert } from "node:assert";
import { profile } from "../src/profiles.js";
import { publicReport } from "../src/public.js";

const examples = [
  "https://x.com/NASA",
  "https://www.linkedin.com/in/satyanadella/",
  "https://www.linkedin.com/company/openai/",
  "https://www.linkedin.com/company/microsoft/",
];
const links = process.argv.length > 2 ? process.argv.slice(2) : examples;
for (const link of links) {
  try {
    const target = profile(link);
    const r = await publicReport(target, AbortSignal.timeout(65000));
    assert.equal(r.source, "Public");
    assert.equal(r.platform, target.platform);
    assert.equal(r.handle.toLowerCase(), target.id.toLowerCase());
    assert.equal(r.metric, target.platform === "X" ? "Views" : "Reactions");
    const measured = r.posts.filter((p) => p.views !== null);
    assert.ok(
      measured.length >= 2,
      "Expected at least two measured posts. " + (r.issues || []).join(" "),
    );
    assert.ok(
      measured.some((p) => p.title.trim()),
      "Missing post text",
    );
    assert.equal(
      new Set(r.posts.map((p) => p.id)).size,
      r.posts.length,
      "Duplicate IDs",
    );
    for (const post of measured) {
      assert.ok(
        Number.isSafeInteger(post.views) && post.views >= 0,
        "Invalid count",
      );
      const u = new URL(post.url);
      assert.equal(u.protocol, "https:");
      if (target.platform === "X") {
        assert.equal(u.hostname, "x.com");
        assert.equal(
          u.pathname.toLowerCase(),
          "/" + target.id.toLowerCase() + "/status/" + post.id,
        );
      } else {
        assert.match(u.hostname, /(^|\.)linkedin\.com$/);
        assert.match(u.pathname, /^\/(pulse|posts|feed\/update)\//);
      }
    }
    console.log(
      "PASS",
      r.platform,
      r.name,
      measured.length,
      "of",
      r.posts.length,
      "with",
      r.metric.toLowerCase(),
      "via",
      r.via,
    );
  } catch (err) {
    console.error("FAIL", err.message);
    process.exitCode = 1;
  }
}
