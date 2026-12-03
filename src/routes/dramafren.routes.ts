import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import dramafrenController from "@controllers/dramafren.controller.js";

const dramafrenRouter = Router();

dramafrenRouter.get("/", dramafrenController.getRoot);
dramafrenRouter.get("/series", serverCache(10), dramafrenController.getSeriesList);
dramafrenRouter.get("/series/:book", serverCache(10), dramafrenController.getSeriesDetails);
dramafrenRouter.get("/episode/:book/:episode", serverCache(10), dramafrenController.getEpisode);

export default dramafrenRouter;
