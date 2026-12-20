# Profile Analyzer

**[Open the live GitHub Pages app](https://hassanraza-ai.github.io/profile_analyzer/)**

Explore how wording and publishing time relate to X (Twitter) views or LinkedIn reactions. Paste a profile URL or select a live example on the home page. [Read the build prompt](BRIEF.md).

![Profile Analyzer home page with X and LinkedIn examples](docs/overview.png)

## Paste a link

Enter a public profile URL and select **Analyze**. Try `https://x.com/NASA`, `https://www.linkedin.com/in/satyanadella/` or `https://www.linkedin.com/company/openai/`. No API keys, login or file uploads are needed for public lookups. CSV imports are optional.

The static app normalizes recognized links, removes tracking parameters and queries public data services directly from the browser. It only measures what these services return. Results can be cached, incomplete, blocked or rate limited. A profile being visible while signed in does not imply that its feed is available publicly. The app never fills missing counts with demo values. When only metadata is available, it returns a summary. Captions without outcomes support frequency analysis only.

| Public source | Data the app can use |
| --- | --- |
| X / Twitter | Public post text, views, likes and replies. Visible posts may be pinned or selected for popularity. Publication times can be derived from X snowflake IDs. |
| LinkedIn | Personal articles and posts or organization updates attributed to the requested account. Reactions are the outcome. There are no public impression estimates. |

## Automatic history collection

The report appears as soon as it has results. Leave it open to continue collecting. The app fetches one page at a time, starting requests about 3.3 seconds apart or more. The statistics update as the report grows. There is no fixed number of posts to collect. Select **Pause** or **Resume** at any time. Switching to another report suspends the current one. Returning to it in the same tab resumes collection unless you paused it. Refreshing clears the reports and cursors.

- X follows the public posts, posts and replies, and media timelines. Where the profile lists highlights or a popular-post feed, the app checks those too. Only matching authors are eligible. Quoted text, reposts and other people’s contributions to a thread are excluded. Each post ID counts once, and a subsequent observation may fill missing fields.
- LinkedIn checks personal activity, posts, articles or company updates. It follows public next-page links scoped to the account. The collector also uses the oldest listed article to find related articles by the same author. It checks each new byline before adding an article. A sign-in page or unavailable activity cannot supply additional posts.
- **Collection details** explains repeated pages and unavailable sources. Rate limits and temporary failures trigger a wait and retry. A second rate limit pauses collection. After three consecutive empty X pages with new cursors, the app continues the remaining feeds and offers **Check further**. No previous results are discarded.
- The lifetime counter shown by X can include content outside the public feeds. **All time** means every retrieved post, including those without dates. It does not guarantee complete platform history. Exports reflect the data available at download time.

If the public X timeline fails, the app asks Teapawt directly for up to eight recent posts. It checks matching post IDs and authors against FxTwitter for view counts. When only likes are available, the entire comparison uses likes. Missing counts stay empty. The report explains limited coverage under **Why is this report limited?** and provides a **Retry timeline** button. If all post sources are unavailable, metadata alone cannot support performance analysis.

On LinkedIn, authored posts and article headlines are combined in the returned sample. Shared material from other authors is excluded. The page can show a limited selection of activities and articles from different time periods. An inaccessible public profile may return no data at all. Use **Retry LinkedIn** when only a summary is available.

## Appearance

Open the palette button or **Appearance** in the sidebar. Choose Light, Dark, Paper or System and combine it with Emerald, Ocean, Violet, Rose, Amber or Slate. System follows your device setting. Your browser stores the appearance preference locally. Select **Reset to default** to restore Light and Emerald.

## Privacy and traffic measurement

Public lookups share the normalized profile address or handle with [Jina Reader](https://jina.ai/reader/) (including the Teapawt public X timeline at www.xitter.cf and its pagination cursor), [FxTwitter](https://github.com/FixTweet/FxTwitter) for X account metadata, [Microlink](https://microlink.io/) for fallback X and LinkedIn metadata. For the alternate X lookup, the browser sends the handle to Teapawt’s public `get_profile` tool, then sends the handle and public post IDs to FxTwitter and, if necessary, VxTwitter for likes and replies. These providers see network information such as IP addresses and may cache content. The app does not forward sign-in cookies. Treat results as exploratory and respect each platform's terms.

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

**Try a live report** by selecting NASA, Satya Nadella or OpenAI. Each button requests public data when clicked. Select the Profile Analyzer logo to return to the start page and reopen reports from this tab. Select **Word analysis** to search for a word or adjacent two-word phrase. Select a row for group medians, within-month comparisons and matching posts. Select **Content** for search, ranking, post details and quartiles. **Posting patterns** compares weekdays, four-hour UTC windows and text length. **Export** downloads CSV files for the period. Refreshing clears all reports.

## Deploying GitHub Pages

Run `npm run pages`. Publish **only the contents** of `dist-pages/` to the root of the `gh-pages` branch, including `.nojekyll`. GitHub Pages is configured to serve that branch. A push to main alone does not republish the app. The production build targets /profile_analyzer/ and does not use a Node server or request visitor credentials.

## Optional private server integrations

For deeper access in a local installation, copy `.env.example` to `.env`, configure only the services you use, and restart. Never commit secrets. If a provider is configured the local app can use it before falling back to public data. LinkedIn personal profiles always use the public lookup. The table describes the optional APIs.

| Platform and URL pattern | Access and setup | Scope of one lookup |
| --- | --- | --- |
| [X](https://docs.x.com/x-api/posts/user-posts-timeline-by-user-id) · x.com/handle or twitter.com/handle | X_BEARER_TOKEN with access and credits for user lookup and post timelines. [X API usage may cost money](https://docs.x.com/x-api/getting-started/pricing). | Up to 100 posts excluding replies and reposts. Uses impressions when provided. |
| [LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/organizations/share-statistics) · linkedin.com/company/slug | LINKEDIN_TOKEN with organization social and reporting access, supported LINKEDIN_VERSION (YYYYMM), numeric LINKEDIN_ORG_ID and corresponding LINKEDIN_SLUG. Verify that mapping yourself. | Up to 30 organization posts with share or UGC impressions. Personal accounts use public snapshots. |

Tokens must be obtained and renewed through each provider. There is no OAuth enrollment or refresh service. An inaccessible profile, missing primary metric or failed request never produces a simulated report. Some posts can be omitted by the provider or lack statistics. A snapshot is the returned sample, not a guarantee of complete account history.

**Private server only.** The optional backend has no sign-in. By default npm start binds to loopback. Use only on a trusted private machine or behind authenticated HTTPS. Anyone with access to the server may use its configured quota and see data for its authorized profiles. The server applies a global guard of 20 requests per minute, four simultaneous requests and a 35-second upstream deadline per lookup. Avoid logging request bodies. npm run preview binds to all interfaces for an access-controlled preview.

## CSV input

One row per post. CSV parsing and analysis run in your browser. Supply title or caption and an outcome, prioritized in the order views, impressions, likes or reactions. Use one account, one measurement window and a consistent definition per file. Use raw counts, leave unknown values empty and include zero only for a measured zero.

```csv
id,title,date,views,likes,comments
a1,My studio setup,2026-01-06T18:00:00Z,1200,53,6
a2,"Three cameras, one test",2026-01-11T09:00:00Z,950,34,3
```

- The import dialog provides a template. Recognized aliases include Post text, Created at, Tweet text, Impressions, Reactions and Replies. Convert spreadsheets to CSV first. Rename unmatched headers to the names above. Aggregate-only reports cannot support word comparisons.
- Prefer ISO dates and timestamps. Slash dates use US month/day/year. Unzoned times are interpreted as UTC. Missing dates are included in All time but excluded from time-based summaries. Date-only rows do not contribute to hour-of-day analysis.
- The importer accepts up to 8 MB, 5,000 posts and 150,000 tokens. Duplicate explicit IDs, malformed counts or bad columns block the import. An aggregate Total row with no title is skipped.
- Downloaded files escape spreadsheet formula prefixes. They contain the selected data and should be handled as private records.

## Account statistics

Open **Statistics** or **Account statistics** for the current date range. Each metric has its own count of observations, total, mean, standard deviation, minimum, maximum, median and percentiles. Standard deviation uses the measured set as its population. The top-decile share divides the sum of the largest ⌈n/10⌉ outcomes by the total. Zero totals have no defined share. Publication frequency uses dated posts per seven days of the inclusive calendar span, including gaps. Monthly and yearly tables group posts in UTC. Undated posts are counted separately. **Download statistics** includes distributions for the selection and the chosen publication periods.

## Reading the statistics

- Counts are current snapshots grouped by **publication time**. The time series does not reconstruct daily traffic. Empty bins are rendered at zero and identified on hover. Each rolling range ends on the newest post. Relative changes compare the preceding window of the same duration. Profile age, incomplete API pages and time since publication can bias trends.
- Engagement is 100 × sum(likes + comments) / sum(views or impressions) among complete records. Missing values are excluded. Likes-only reports use average replies instead. Quartiles interpolate sorted observations.
- Normalize Unicode (NFKC), lowercase, remove URLs, extract letter/number tokens and preserve internal apostrophes. Count presence once per post. Adjacent pairs are a separate analysis. This tokenizer does not perform language-specific segmentation, stemming or semantic analysis.
- For each term, compare posts with usable text and a measured outcome to the remaining eligible posts without that term. Display group sizes, arithmetic means and medians. The estimated lift is 100 × (exp(mean(log(1 + count)) with the term − mean(log(1 + count)) without it) − 1). This handles zeros and reduces the influence of very large counts. The overview hides common English words and requires at least three posts per group.
- At 10 or more posts per group and positive standard error, use a two-sided Welch t-test on logged values and back-transform the pointwise 95% interval. Apply Benjamini–Hochberg adjustment across all testable terms before display filtering, separately for words and phrases. No correction spans multiple user-selected date windows. Small samples, dependent posts or correlated terms can invalidate nominal error guarantees.
- The within-month check uses only publication months with both groups. It averages the within-month log differences weighted by n₁n₀/(n₁+n₀) before back-transformation. This is equivalent to a term indicator with month fixed effects on the logged metric. It is descriptive and cannot control for every factor.
- These associations cannot prove a title caused more views. Topics, co-occurring words, thumbnails, audience growth, promotion and formats can all affect the estimate. Test promising hypotheses prospectively.

## Verification

`npm test` checks both platforms with deterministic fixtures, including author matching, nested cards, duplicates, missing counts, network failures, CSV handling, URL validation and statistical calculations. The Welch reference values were checked against SciPy.

Run `npm run test:live -- --history https://www.linkedin.com/in/satyanadella/` to exercise automatic collection for one account. Large public timelines may take several minutes. Run `npm run test:live` to contact public sources for NASA on X and Satya Nadella, OpenAI and Microsoft on LinkedIn. To choose other examples, run `npm run test:live -- https://x.com/NASA https://www.linkedin.com/company/openai/`. This optional check requires network access. It fails on metadata-only results, missing primary metrics, duplicate IDs, or fewer than two measured posts. Provider availability and samples vary.

The live browser checks cover profile submissions, switching accounts, opening reports, browsing terms, dates, post details and exporting counts. The optional credentialed server adapters use simulated responses in tests.
