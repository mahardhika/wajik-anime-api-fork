import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import atsuController from "@controllers/atsu.controller.js";

const atsuRouter = Router();

atsuRouter.get("/", atsuController.getRoot);
atsuRouter.get("/series", serverCache(10), atsuController.getSeriesList);
atsuRouter.get("/series/:id", serverCache(10), atsuController.getSeriesDetails);
atsuRouter.get("/chapter/:id", serverCache(10), atsuController.getChapter);

export default atsuRouter;
