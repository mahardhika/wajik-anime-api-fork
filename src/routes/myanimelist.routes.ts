import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import myanimelistController from "@controllers/myanimelist.controller.js";

const myanimelistRouter = Router();

myanimelistRouter.get("/", myanimelistController.getRoot);
myanimelistRouter.get("/kind", serverCache(60), myanimelistController.getKind);

export default myanimelistRouter;
