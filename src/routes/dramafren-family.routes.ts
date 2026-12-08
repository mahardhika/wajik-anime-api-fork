import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import controller from "@controllers/dramafren-family.controller.js";

/**
 * One router per sister, under its own name:
 *
 *   /dramawave/series?page=1        the listing
 *   /dramawave/series?q=<kata>      a search
 *   /dramawave/series/:id           one drama and its episodes
 *   /dramawave/episode/:id/:ep      the video of one episode
 */
function routerFor(site: string): Router {
  const router = Router();

  router.get("/series", serverCache(10), (req, res, next) => {
    req.params.site = site;
    controller.getSeriesList(req, res, next);
  });
  router.get("/series/:id", serverCache(10), (req, res, next) => {
    req.params.site = site;
    controller.getSeriesDetails(req, res, next);
  });
  router.get("/episode/:id/:episode", serverCache(5), (req, res, next) => {
    req.params.site = site;
    controller.getEpisode(req, res, next);
  });

  return router;
}

export const dramawaveRouter = routerFor("dramawave");
export const dramaboxRouter = routerFor("dramabox");
export const goodshortRouter = routerFor("goodshort");
