import { day } from "./stats.js";
const topics = [
  ["AI Tools", 12],
  ["Desk Setup", 7],
  ["Camera Gear", 4],
  ["MacBook Pro", 5],
  ["Productivity Apps", 3],
  ["Wireless Headphones", 6],
  ["Home Office", 2],
  ["Editing Workflow", 8],
  ["Travel Kit", 9],
  ["iPhone", 10],
  ["Smartwatch", 13],
  ["Coding Tools", 12],
  ["Minimal Setup", 3],
  ["AI Workflow", 5],
  ["Studio Lighting", 8],
  ["Photography Kit", 14],
  ["Night Photography", 15],
  ["AI Apps", 10],
  ["Productivity System", 7],
  ["Desk Accessories", 2],
];
const titles = [
  "My Favorite $ of the Year",
  "The Ultimate $ Guide",
  "How I Use My $ Every Day",
  "Testing the Most Popular $",
  "My Minimal $ Explained",
  "The Truth About My $",
  "What Nobody Tells You About $",
  "$ for Beginners",
  "A Week With My New $",
  "Is This $ Worth It?",
  "I Upgraded My $",
  "How to Get More From Your $",
  "The Best $ for Creators",
  "I Tested This $ for 30 Days",
  "What I Learned From My $",
  "Why I Switched to This $",
  "My Honest Thoughts on $",
  "The Only $ I Recommend",
  "An Inside Look at My $",
  "Everything Wrong With My $",
];
const trend = [
  41, 55, 47, 59, 66, 48, 44, 56, 83, 68, 64, 51, 61, 72, 59, 87, 109, 82, 69,
  75, 58, 71, 94, 132, 98, 86, 103, 76, 91, 111,
];
const featured = {
  6: ["7 AI Tools I Actually Use Every Day", 12],
  13: ["My Minimal Desk Setup for 2026", 7],
  0: ["I Switched to the New MacBook Pro", 5],
  3: ["The Best Camera Gear for Creators", 4],
  21: ["How AI Changed My Editing Workflow", 8],
  14: ["The Ultimate Productivity Desk Setup", 3],
  7: ["I Tried 50 Free AI Tools", 10],
};
function demo(name, handle, platform, avatar, seed) {
  const posts = [],
    today = Math.floor(Date.now() / day) * day;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const metric = platform === "X" ? "Impressions" : "Views";
  const used = new Set();
  for (let i = 0; i < 180; i++) {
    const main = platform === "YouTube";
    const total =
      main && i < 30
        ? trend[29 - i] * 1000 + Math.floor(rand() * 1000)
        : Math.floor(
            (rand() * 0.9 + 0.25) *
              (main ? 96000 : platform === "X" ? 36000 : 63000),
          );
    const count = main && featured[i] ? 1 : rand() < 0.58 ? 2 : 1;
    let left = total;
    for (let j = 0; j < count; j++) {
      let title, image;
      do {
        const [t, img] = topics[Math.floor(rand() * topics.length)];
        image = img;
        title = titles[Math.floor(rand() * titles.length)].replace("$", t);
      } while (used.has(title));
      if (main && featured[i]) [title, image] = featured[i];
      used.add(title);
      const views =
        j === count - 1 ? left : Math.floor(total * (0.38 + rand() * 0.25));
      left -= views;
      const likes = Math.round((0.025 + rand() * 0.047) * views),
        comments = Math.round((0.001 + rand() * 0.005) * views);
      posts.push({
        id: posts.length + "",
        date: new Date(
          today - i * day + (i ? Math.floor(8 + rand() * 14) : 0) * 3600000,
        ).toISOString(),
        views,
        likes,
        comments,
        title: main
          ? title
          : platform === "X"
            ? title + " — here’s what stood out."
            : title + " ✨ #tech #creators",
        image: "./demo/" + image + ".webp",
      });
    }
  }
  return {
    name,
    handle,
    platform,
    metric,
    posts,
    avatar: "./demo/" + avatar,
    source: "Sample",
  };
}
export const demos = [
  demo("Alex Morgan", "alexmorgan", "YouTube", "1.webp", 214),
  demo("Sofia Chen", "sofiacreates", "Instagram", "16.jpg", 777),
  demo("James Cole", "jamescole", "X", "17.jpg", 223),
];
