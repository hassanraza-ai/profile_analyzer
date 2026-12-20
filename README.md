# Profile Analyzer

**[Open the live GitHub Pages app](https://hassanraza-ai.github.io/profile_analyzer/)**

Explore how titles, captions and publishing patterns relate to the performance of a single social account. Paste a profile URL, import a CSV, or try a fictional sample profile. [Read the build prompt](BRIEF.md).

![Profile Analyzer showing a fictional YouTube report](docs/overview.png)

## Paste a link

Enter a public profile URL and select **Analyze**. Try `https://x.com/NASA`, `https://www.linkedin.com/in/satyanadella/` or `https://www.linkedin.com/company/openai/`. No API keys, login or file uploads are needed for public lookups. CSV imports are optional.

The static app normalizes recognized links, removes tracking parameters and queries public data services directly from the browser. It only measures what these services return. Results can be cached, incomplete, blocked or rate limited. A profile being visible while signed in does not imply that its feed is available publicly. The app never fills missing counts with demo values. When only metadata is available, it returns a summary. Captions without outcomes support frequency analysis only.

| Public source | Data the app can use |
| --- | --- |
| X / Twitter | Public post text, views, likes and replies. Visible posts may be pinned or selected for popularity. Publication times can be derived from X snowflake IDs. |
| LinkedIn | Personal articles and posts or organization updates attributed to the requested account. Reactions are the outcome. There are no public impression estimates. |
| YouTube | Visible video titles with rounded view counts. Relative publication ages are excluded from exact dates. |
| Instagram | Account totals and visible grid captions when available. |
| Facebook | Public Page metadata and summary counts only. |
| TikTok | Public account totals and any video metrics present in the profile snapshot. |
| Bluesky | Public feed using likes. Replies and reposts are filtered out. |

On supported X reports, **Load older posts** extends the sample. **Include recent replies** adds a page from the account’s replies feed. Both controls filter to the requested author and remove duplicate post IDs. Quoted text and reposts are excluded. Blank counts are treated as missing.

If the public X timeline fails, the app asks Teapawt directly for up to eight recent posts. It checks matching post IDs and authors against FxTwitter for view counts. When only likes are available, the entire comparison uses likes. Missing counts stay empty. The report explains limited coverage under **Why is this report limited?** and provides a **Retry timeline** button. If all post sources are unavailable, metadata alone cannot support performance analysis.

## Appearance

Open the palette button or **Appearance** in the sidebar. Choose Light, Dark, Paper or System and combine it with Emerald, Ocean, Violet, Rose, Amber or Slate. System follows your device setting. Your browser stores the appearance preference locally. Select **Reset to default** to restore Light and Emerald.

## Privacy and traffic measurement

Public lookups share the normalized profile address or handle with [Jina Reader](https://jina.ai/reader/) (including the Teapawt public X timeline at www.xitter.cf and its pagination cursor), [FxTwitter](https://github.com/FixTweet/FxTwitter) for X account metadata, [Microlink](https://microlink.io/) for fallback X and LinkedIn metadata, or the Bluesky public API. For the alternate X lookup, the browser sends the handle to Teapawt’s public `get_profile` tool, then sends the handle and public post IDs to FxTwitter and, if necessary, VxTwitter for likes and replies. These providers see network information such as IP addresses and may cache content. The app does not forward sign-in cookies. Treat results as exploratory and respect each platform's terms.

On the production GitHub Pages path, the existing Google Analytics property runs in a separate frame reporting the canonical page. Microsoft Clarity starts with masked content and stops before input, imports or lookups. No profile URLs, post text or report values are included in custom analytics events. Use **Privacy & analytics** in the sidebar to manage your shared preference across the owner's GitHub Pages sites. Global Privacy Control and Do Not Track disable both tools. Neither tool runs on local builds.

## Run locally

Use Node.js 24 LTS with npm. From the repository root run

```sh
npm ci
npm test
npm run build
npm start
```

Visit [localhost on port 3000](http://localhost:3000). Run `npm run dev` to rebuild and start in one step. Rebuild after editing the client. The optional Node server serves the app and supports provider-specific credentials for private installations.

**Try a live report** by entering `https://bsky.app/profile/bsky.app` and selecting **Analyze**. Select **Word analysis** to search for a word or adjacent two-word phrase. Select a row for group medians, within-month comparisons and matching posts. Select **Content** for search, ranking, post details and quartiles. **Posting patterns** compares weekdays, four-hour UTC windows and text length. **Export** downloads CSV files for the period. Refreshing clears all reports.

## Deploying GitHub Pages

Run `npm run pages`. Publish **only the contents** of `dist-pages/` to the root of the `gh-pages` branch, including `.nojekyll`. GitHub Pages is configured to serve that branch. A push to main alone does not republish the app. The production build targets /profile_analyzer/ and does not use a Node server or request visitor credentials.

## Optional private server integrations

For deeper access in a local installation, copy `.env.example` to `.env`, configure only the services you use, and restart. Never commit secrets. If a provider is configured the local app can use it before falling back to public data. LinkedIn personal profiles always use the public lookup. The table describes the optional APIs.

| Platform and URL pattern | Access and setup | Scope of one lookup |
| --- | --- | --- |
| [YouTube](https://developers.google.com/youtube/data/guides/implementation/channels) · youtube.com/@handle | Enable YouTube Data API v3 in Google Cloud and set YOUTUBE_API_KEY. Channel IDs and legacy /user/ links work too. | Up to 10 pages of 50 upload IDs, then public video titles and views. Shorts and longer videos are pooled. |
| [X](https://docs.x.com/x-api/posts/user-posts-timeline-by-user-id) · x.com/handle or twitter.com/handle | X_BEARER_TOKEN with access and credits for user lookup and post timelines. [X API usage may cost money](https://docs.x.com/x-api/getting-started/pricing). | Up to 100 posts excluding replies and reposts. Uses impressions when provided. |
| [Instagram](https://developers.facebook.com/docs/instagram-platform/) · instagram.com/handle | INSTAGRAM_TOKEN for an authorized professional account using Instagram Login with basic and insights access. | Up to 25 media items, captions and views. |
| [Facebook](https://developers.facebook.com/docs/graph-api/reference/insights/) · facebook.com/page | FACEBOOK_PAGE_TOKEN for the matching Page with Page engagement and insights access. | Up to 25 Page posts, messages and post_media_view. |
| [LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/organizations/share-statistics) · linkedin.com/company/slug | LINKEDIN_TOKEN with organization social and reporting access, supported LINKEDIN_VERSION (YYYYMM), numeric LINKEDIN_ORG_ID and corresponding LINKEDIN_SLUG. Verify that mapping yourself. | Up to 30 organization posts with share or UGC impressions. Personal accounts use public snapshots. |
| [TikTok](https://developers.tiktok.com/doc/display-api-get-started) · tiktok.com/@handle | TIKTOK_TOKEN for the authorized creator with user.info.basic, user.info.profile and video.list. | Up to 20 public videos with views. |
| [Bluesky](https://docs.bsky.app/docs/api/app-bsky-feed-get-author-feed) · bsky.app/profile/handle | Public API, no key. | First 100 feed entries at most, excluding reposts and replies. Uses likes, since the feed lacks views. |

Meta API version defaults to v24.0. Set META_VERSION for a different supported version on the server. Tokens must be obtained and renewed through each provider. There is no OAuth enrollment or refresh service. An inaccessible profile, missing primary metric or failed request never produces a simulated report. Some posts can be omitted by the provider or lack statistics. A snapshot is the returned sample, not a guarantee of complete account history.

**Private server only.** The optional backend has no sign-in. By default npm start binds to loopback. Use only on a trusted private machine or behind authenticated HTTPS. Anyone with access to the server may use its configured quota and see data for its authorized profiles. The server applies a global guard of 20 requests per minute, four simultaneous requests and a 35-second upstream deadline per lookup. Avoid logging request bodies. npm run preview binds to all interfaces for an access-controlled preview.

## CSV input

One row per post. CSV parsing and analysis run in your browser. Supply title or caption and an outcome, prioritized in the order views, impressions, likes. Use one account, one measurement window and a consistent definition per file. Use raw counts, leave unknown values empty and include zero only for a measured zero.

```csv
id,title,date,views,likes,comments
a1,My studio setup,2026-01-06T18:00:00Z,1200,53,6
a2,"Three cameras, one test",2026-01-11T09:00:00Z,950,34,3
```

- The import dialog provides a template. Recognized aliases include Video title, Video publish time, Tweet text, Impressions and Comments added. Convert spreadsheets to CSV first. Rename unmatched headers to the names above. Aggregate-only reports cannot support word comparisons.
- Prefer ISO dates and timestamps. Slash dates use US month/day/year. Unzoned times are interpreted as UTC. Missing dates are included in All time but excluded from time-based summaries. Date-only rows do not contribute to hour-of-day analysis.
- The importer accepts up to 8 MB, 5,000 posts and 150,000 tokens. Duplicate explicit IDs, malformed counts or bad columns block the import. The YouTube Studio aggregate Total row with no title is skipped.
- Downloaded files escape spreadsheet formula prefixes. They contain the selected data and should be handled as private records.

## Reading the statistics

- Counts are current snapshots grouped by **publication time**. The time series does not reconstruct daily traffic. Empty bins are rendered at zero and identified on hover. Each rolling range ends on the newest post. Relative changes compare the preceding window of the same duration. Profile age, incomplete API pages and time since publication can bias trends.
- Engagement is 100 × sum(likes + comments) / sum(views or impressions) among complete records. Missing values are excluded. Likes-only reports use average replies instead. Quartiles interpolate sorted observations.
- Normalize Unicode (NFKC), lowercase, remove URLs, extract letter/number tokens and preserve internal apostrophes. Count presence once per post. Adjacent pairs are a separate analysis. This tokenizer does not perform language-specific segmentation, stemming or semantic analysis.
- For each term, compare posts with usable text and a measured outcome to the remaining eligible posts without that term. Display group sizes, arithmetic means and medians. The estimated lift is 100 × (exp(mean(log(1 + count)) with the term − mean(log(1 + count)) without it) − 1). This handles zeros and reduces the influence of very large counts. The overview hides common English words and requires at least three posts per group.
- At 10 or more posts per group and positive standard error, use a two-sided Welch t-test on logged values and back-transform the pointwise 95% interval. Apply Benjamini–Hochberg adjustment across all testable terms before display filtering, separately for words and phrases. No correction spans multiple user-selected date windows. Small samples, dependent posts or correlated terms can invalidate nominal error guarantees.
- The within-month check uses only publication months with both groups. It averages the within-month log differences weighted by n₁n₀/(n₁+n₀) before back-transformation. This is equivalent to a term indicator with month fixed effects on the logged metric. It is descriptive and cannot control for every factor.
- These associations cannot prove a title caused more views. Topics, co-occurring words, thumbnails, audience growth, promotion and formats can all affect the estimate. Test promising hypotheses prospectively.

## Verification

`npm test` covers URL validation, imports, missing metrics, dates, group comparisons, inference and adapter fixtures for all seven services. The Welch reference values were checked against SciPy. The published static build was checked in Chromium with live X, LinkedIn, Bluesky and YouTube profiles and mobile privacy controls. The Google Analytics and Clarity scripts and outgoing requests were checked with test collection intercepted. No analytics dashboard was accessed. Credentialed endpoints were tested with simulated responses only. Provider permissions, API versions and field availability must be checked with real credentials before relying on those results.

Sample profiles use generated metrics and [Unsplash images](ASSETS.txt). Names and metrics are fictional and do not describe the people pictured.
