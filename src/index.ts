import { clientCache } from "@middlewares/cache.js";
import appConfig from "@configs/app.config.js";
import express from "express";
import errorHandler from "@middlewares/errorHandler.js";
import otakudesuRouter from "@routes/otakudesu.routes.js";
import samehadakuRouter from "@routes/samehadaku.routes.js";
import kuramanimeRouter from "@routes/kuramanime.routes.js";
import oploverzRouter from "@routes/oploverz.routes.js";
import anoboyRouter from "@routes/anoboy.routes.js";
import { searchSitePage } from "@helpers/siteSearch.js";
import demaRouter from "@routes/dema.routes.js";
import aniwavesRouter from "@routes/aniwaves.routes.js";
import shinigamiRouter from "@routes/shinigami.routes.js";
import atsuRouter from "@routes/atsu.routes.js";
import myanimelistRouter from "@routes/myanimelist.routes.js";
import readComicsOnlineRouter from "@routes/readcomicsonline.routes.js";
import dramafrenRouter from "@routes/dramafren.routes.js";
import {
  dramaboxRouter,
  dramawaveRouter,
  goodshortRouter,
} from "@routes/dramafren-family.routes.js";
import setPayload from "@helpers/setPayload.js";
import cors from "cors";

const { PORT } = appConfig;
const app = express();

app.use(cors());
app.use(clientCache(1));

app.get("/", (req, res) => {
  const routes: IRouteData[] = [
    {
      method: "GET",
      path: "/otakudesu",
      description: "Otakudesu",
      pathParams: [],
      queryParams: [],
    },
    {
      method: "GET",
      path: "/kuramanime",
      description: "Kuramanime",
      pathParams: [],
      queryParams: [],
    },
    {
      method: "GET",
      path: "/oploverz",
      description: "Oploverz",
      pathParams: [],
      queryParams: [],
    },
    {
      method: "GET",
      path: "/anoboy",
      description: "Anoboy",
      pathParams: [],
      queryParams: [],
    },
    {
      method: "GET",
      path: "/myanimelist",
      description: "MyAnimeList sebagai rujukan jenis karya",
      pathParams: [],
      queryParams: [],
    },
    {
      method: "GET",
      path: "/dema",
      description: "DEMA737CH",
      pathParams: [],
      queryParams: [],
    },
    {
      method: "GET",
      path: "/aniwaves",
      description: "Aniwaves",
      pathParams: [],
      queryParams: [],
    },
  ];

  res.json(
    setPayload(res, {
      data: { routes },
    }),
  );
});

/**
 * The search of the sites that answer with a page instead of an api.
 *
 * One address for every source that has no search route of its own:
 * the question is passed to the search page of the site, and the links
 * that lead to a title are the answer. The answer is the site's own -
 * when the site has no title for the words, the answer is empty.
 */
const SITE_SEARCH: Record<string, { base: string; path: string }> = {
  kuramanime: { base: "https://kuramanime.ing", path: "/?s=" },
  dema: { base: "https://www.dema737ch.my.id", path: "/?s=" },
  aniwaves: { base: "https://aniwaves.tv", path: "/?s=" },
  dramafren: { base: "https://v2.dramafren.org", path: "/?s=" },
};

app.get("/site-search/:source", async (req, res, next) => {
  try {
    const site = SITE_SEARCH[String(req.params.source)];

    if (!site) return res.status(404).json({ error: "unknown_source" });

    const query = String(req.query.q ?? "").trim();

    if (!query) {
      return res.json(setPayload(res, { data: { seriesList: [], animeList: [], query } }));
    }

    const hits = await searchSitePage(`${site.base}${site.path}${encodeURIComponent(query)}`, site.base, 20);

    // The card carries the name under every field the adapters of the
    // app read, so one shape serves all of them.
    const cards = hits.map((hit) => ({
      title: hit.title,
      seriesPath: hit.seriesPath,
      animeId: hit.seriesPath.replace(/^\/+|\/+$/g, ""),
      slug: hit.seriesPath.replace(/^\/+|\/+$/g, "").split("/").pop() ?? "",
      href: hit.seriesPath,
      id: hit.seriesPath,
      url: `${site.base}${hit.seriesPath}`,
      poster: null,
      kind: "series",
    }));

    return res.json(setPayload(res, { data: { seriesList: cards, animeList: cards, query } }));
  } catch (error) {
    return next(error);
  }
});

app.use("/otakudesu", otakudesuRouter);
app.use("/kuramanime", kuramanimeRouter);
app.use("/samehadaku", samehadakuRouter);
app.use("/oploverz", oploverzRouter);
app.use("/anoboy", anoboyRouter);
app.use("/dema", demaRouter);
app.use("/aniwaves", aniwavesRouter);
app.use("/shinigami", shinigamiRouter);
app.use("/atsu", atsuRouter);
app.use("/myanimelist", myanimelistRouter);
app.use("/readcomicsonline", readComicsOnlineRouter);
app.use("/dramafren", dramafrenRouter);
// The three sisters of dramafren: the same application behind the
// same gate, three shapes of their own.
app.use("/dramawave", dramawaveRouter);
app.use("/dramabox", dramaboxRouter);
app.use("/goodshort", goodshortRouter);

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`server is running on http://localhost:${PORT}`);
});
