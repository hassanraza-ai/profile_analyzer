import express from "express";
import { publicReport } from "./src/public.js";
import { analyze, configured } from "./providers.js";
import { sources, profile } from "./src/profiles.js";

const app = express();
app.disable("x-powered-by");
app.use("/api", express.json({ limit: "16kb" }), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.get("Sec-Fetch-Site") === "cross-site") return res.sendStatus(403);
  next();
});
app.get("/api/sources", (req, res) =>
  res.json(Object.keys(sources).filter((s) => configured(s, process.env))),
);
let pending = 0,
  requests = [];
app.post("/api/analyze", async (req, res) => {
  const input = req.body?.url;
  if (typeof input !== "string" || input.length > 1000)
    return res.status(400).json({ error: "Enter a profile link." });
  requests = requests.filter((t) => Date.now() - t < 60000);
  if (pending >= 4 || requests.length >= 20)
    return res
      .status(429)
      .json({ error: "Please wait a minute before analyzing more profiles." });
  pending++;
  requests.push(Date.now());
  try {
    const target = profile(input.trim());
    if (
      !req.body.credentials &&
      (!configured(target.platform, process.env) || target.kind === "in")
    ) {
      const controller = new AbortController();
      res.once("close", () => controller.abort());
      return res.json(await publicReport(target, controller.signal));
    }
    let env = process.env;
    if (req.body.credentials) {
      const { platform } = target;
      const fields = sources[platform][0].split(" ").filter(Boolean);
      const provided = req.body.credentials;
      if (
        fields.some(
          (k) =>
            typeof provided[k] !== "string" ||
            !provided[k].trim() ||
            /[\r\n]/.test(provided[k]),
        )
      )
        throw Error("Fill in all required API fields.");
      env = Object.fromEntries(fields.map((k) => [k, provided[k].trim()]));
    }
    res.json(await analyze(input.trim(), env));
  } catch (error) {
    res.status(422).json({
      error:
        error.constructor === Error
          ? error.message
          : "Unexpected platform response. Check your link or use CSV.",
    });
  } finally {
    pending--;
  }
});
app.use((err, req, res, next) =>
  res.status(400).json({
    error: "Invalid request. Check the size and format of your input.",
  }),
);
app.use(express.static("dist"));
app.listen(
  Number(process.env.PORT || 3000),
  process.env.HOST || "127.0.0.1",
  () => console.log("Profile Analyzer ready"),
);
