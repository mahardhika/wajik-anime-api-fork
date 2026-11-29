import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import aniwavesController from "@controllers/aniwaves.controller.js";

const aniwavesRouter = Router();

aniwavesRouter.get("/", aniwavesController.getRoot);
aniwavesRouter.get("/home", serverCache(10), aniwavesController.getHome);
aniwavesRouter.get("/series", serverCache(10), aniwavesController.getSeriesList);
// The number of the title is the whole of the id, so one segment is
// enough.
aniwavesRouter.get("/series/:animeId", serverCache(10), aniwavesController.getSeriesDetails);
aniwavesRouter.get("/post/:animeId", serverCache(10), aniwavesController.getDetails);

export default aniwavesRouter;
