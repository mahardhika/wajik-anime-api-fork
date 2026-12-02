import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import readComicsOnlineController from "@controllers/readcomicsonline.controller.js";

const readComicsOnlineRouter = Router();

readComicsOnlineRouter.get("/", readComicsOnlineController.getRoot);
readComicsOnlineRouter.get("/popular", serverCache(60), readComicsOnlineController.getPopular);
readComicsOnlineRouter.get("/series", serverCache(10), readComicsOnlineController.getSeriesList);
readComicsOnlineRouter.get("/series/:slug", serverCache(10), readComicsOnlineController.getSeriesDetails);
readComicsOnlineRouter.get(
  "/chapter/:slug/:chapter",
  serverCache(10),
  readComicsOnlineController.getChapter,
);

export default readComicsOnlineRouter;
