# Profile Analyzer · build prompt

Build a responsive analyzer for X (Twitter) profiles and LinkedIn personal and company pages. Put the profile URL field first. Let visitors try real public examples without signing in, uploading files or entering API keys. Do not pre-load personal reports, invent counts, or use fictional data when a lookup fails. Provide a retry button for limited results. Keep reports in memory and allow optional local CSV imports. Offer saved themes and color preferences.

Make it easy to move from a profile overview to an individual post. Show coverage, publication dates, performance distributions, trends by publication cohort, top posts, engagement, title length and posting time. Keep views, impressions and likes distinct. Allow date filtering, search, sorting and downloads.

For every word and two-word phrase, compare posts that use it with those that do not. Count a term once per post. Show examples, group sizes, arithmetic means, medians, a skew-resistant effect estimate, confidence intervals and multiple-testing adjustments. Flag sparse samples, incomplete metrics and likely confounding. Explain the formulas in plain language. Associations cannot establish what caused a post to perform well.

Provide reproducible tests for statistical calculations, imports, URL parsing, API adapters and missing-data behavior. Keep secrets on the server, document setup and validate the experience on desktop and mobile.

## Public edition

Make the primary action a keyless public profile lookup on GitHub Pages, for X and LinkedIn only. Accept both personal and company LinkedIn links. Return only verifiable public information. Identify limited samples, distinguish reactions from views and show a summary when a feed is unavailable. Use the existing Google Analytics and Microsoft Clarity settings and shared privacy controls. Exclude profile lookups and imported content from recording.

## Account history

Automatically follow every available public page for the selected profile. Include authored replies, verify article bylines, deduplicate by ID, and keep results usable as each page arrives. Respect rate limits. Allow pausing and resuming, report incomplete coverage, and show distribution statistics, publication cohorts, and concentration with exports.
