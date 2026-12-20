import Papa from "papaparse";
import { tokens } from "./stats.js";

const normalize = (s) =>
  s.toLowerCase().trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
function parseCount(s) {
  if (!s || /^(n\/a|na|—|-)$/i.test(s)) return null;
  if (
    !/^(\d+|\d{1,3}(,\d{3})+)(\.0+)?$/.test(s) ||
    !Number.isSafeInteger(+s.replaceAll(",", ""))
  )
    return NaN;
  return +s.replaceAll(",", "");
}
function parseDate(s) {
  if (!s) return null;
  if (/^\d{4}-\d\d-\d\d/.test(s)) {
    const date = new Date(s.slice(0, 10));
    if (isNaN(date) || date.toISOString().slice(0, 10) !== s.slice(0, 10))
      return NaN;
  } else if (
    !/^[a-z]{3,9} \d{1,2},? \d{4}$/i.test(s) &&
    !/^\d{1,2}\/\d{1,2}\/\d{4}/.test(s)
  )
    return NaN;
  if (!/(Z|[+-]\d\d:?\d\d|GMT|UTC)$/i.test(s) && !/^\d{4}-\d\d-\d\d$/.test(s))
    s = s.replace("T", " ") + " UTC";
  const d = new Date(s);
  return isNaN(d) ? NaN : d.toISOString();
}
export function parseCSV(text) {
  const { data, errors } = Papa.parse(text, {
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t"],
  });
  if (errors.length || !data.length)
    throw Error("Check CSV delimiters and quotation marks.");
  const headers = data.shift().map(normalize);
  if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length)
    throw Error("Use unique column names.");
  const column = (...names) =>
    names.map((n) => headers.indexOf(n)).find((i) => i >= 0);
  const title = column(
    "title",
    "video title",
    "post title",
    "caption",
    "text",
    "post text",
    "tweet",
    "tweet text",
    "description",
    "content title",
    "post description",
    "post content",
  );
  const date = column(
    "date",
    "published",
    "published at",
    "publishedat",
    "video publish time",
    "publish time",
    "created at",
    "time",
    "post date",
    "publish date",
    "created date",
  );
  const views = column(
    "views",
    "video views",
    "view count",
    "viewcount",
    "plays",
  );
  const impressions = column("impressions", "impression count");
  const likes = column("likes", "like count", "likecount", "reactions");
  const comments = column(
    "comments",
    "comment count",
    "comments added",
    "replies",
    "reply count",
  );
  const id = column("id", "video id", "post id", "tweet id", "content");
  const value = views ?? impressions ?? likes;
  if (title == null || value == null)
    throw Error(
      "Include a title or caption column plus views, impressions or likes.",
    );
  if (data.length > 5001) throw Error("Import at most 5,000 posts per report.");
  const posts = [],
    seen = new Set();
  let words = 0,
    skipped = 0;
  for (const [i, row] of data.entries()) {
    const read = (k) => row[k]?.trim() || "";
    if (/^total$/i.test(read(id)) && !read(title)) {
      skipped++;
      continue;
    }
    if (row.length !== headers.length)
      throw Error("Row " + (i + 2) + " has a different number of columns.");
    const key = read(id);
    if (key && seen.has(key))
      throw Error(
        "Duplicate post ID on row " + (i + 2) + ". Include one row per post.",
      );
    if (key) seen.add(key);
    const counts = [value, likes, comments].map((k) => parseCount(read(k)));
    const time = parseDate(read(date));
    if (counts.some(Number.isNaN) || Number.isNaN(time))
      throw Error(
        "Check row " + (i + 2) + ". Use whole counts and YYYY-MM-DD dates.",
      );
    words += tokens(read(title)).length;
    if (words > 150000 || posts.length >= 5000)
      throw Error("Limit each report to 150,000 words and 5,000 posts.");
    posts.push({
      id: key || "row-" + (i + 2),
      title: read(title),
      date: time,
      views: counts[0],
      likes: counts[1],
      comments: counts[2],
      hasTime: /\d:\d/.test(read(date)),
    });
  }
  if (!posts.some((p) => p.views != null))
    throw Error("No usable counts were found.");
  return {
    posts,
    metric:
      views != null
        ? "Views"
        : impressions != null
          ? "Impressions"
          : headers[likes] === "reactions"
            ? "Reactions"
            : "Likes",
    skipped,
  };
}
export function download(name, data) {
  const text = Papa.unparse(data, { escapeFormulae: true });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
