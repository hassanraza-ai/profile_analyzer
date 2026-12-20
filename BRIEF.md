# Profile Analyzer · build prompt

Build a responsive analytics app for creators who want to understand how the language of their titles and captions relates to post performance. Start with a social profile URL. Recognize YouTube, X/Twitter, Instagram, Facebook, LinkedIn, TikTok and Bluesky. Use documented APIs with the appropriate permissions, explain unavailable access and accept local post-level CSVs. Never substitute sample records for failed requests. Include distinctly labeled, interactive demo accounts.

Make it easy to move from a profile overview to an individual post. Show coverage, publication dates, performance distributions, trends by publication cohort, top posts, engagement, title length and posting time. Keep views, impressions and likes distinct. Allow date filtering, search, sorting and downloads.

For every word and two-word phrase, compare posts that use it with those that do not. Count a term once per post. Show examples, group sizes, arithmetic means, medians, a skew-resistant effect estimate, confidence intervals and multiple-testing adjustments. Flag sparse samples, incomplete metrics and likely confounding. Explain the formulas in plain language. Associations cannot establish what caused a post to perform well.

Provide reproducible tests for statistical calculations, imports, URL parsing, API adapters and missing-data behavior. Keep secrets on the server, document setup and validate the experience on desktop and mobile.

## Public edition

Make the primary action a keyless public profile lookup on GitHub Pages, especially for X and LinkedIn. Accept both personal and company LinkedIn links. Return only verifiable public information. Identify limited samples, distinguish reactions from views and show a summary when a feed is unavailable. Use the existing Google Analytics and Microsoft Clarity settings and shared privacy controls. Exclude profile lookups and imported content from recording.
