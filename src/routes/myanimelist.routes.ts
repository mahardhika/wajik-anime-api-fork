import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import myanimelistController from "@controllers/myanimelist.controller.js";

const myanimelistRouter = Router();

myanimelistRouter.get("/", myanimelistController.getRoot);
myanimelistRouter.get("/manga/top", serverCache(3600), myanimelistController.getTopManga);
myanimelistRouter.get("/kind", serverCache(60), myanimelistController.getKind);

export default myanimelistRouter;
