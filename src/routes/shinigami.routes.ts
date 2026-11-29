import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import shinigamiController from "@controllers/shinigami.controller.js";

const shinigamiRouter = Router();

shinigamiRouter.get("/", shinigamiController.getRoot);
shinigamiRouter.get("/series", serverCache(10), shinigamiController.getSeriesList);
shinigamiRouter.get("/series/:id", serverCache(10), shinigamiController.getSeriesDetails);
shinigamiRouter.get("/chapter/:id", serverCache(10), shinigamiController.getChapter);

export default shinigamiRouter;
