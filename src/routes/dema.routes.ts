import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import demaController from "@controllers/dema.controller.js";

const demaRouter = Router();

demaRouter.get("/", demaController.getRoot);
demaRouter.get("/series", serverCache(10), demaController.getSeriesList);
demaRouter.get("/movie", serverCache(10), demaController.getMovieList);
// The name of the franchise carries spaces, so the route takes the
// rest of the path rather than one segment.
demaRouter.get("/series/*", serverCache(10), demaController.getSeriesDetails);
demaRouter.get("/post/*", serverCache(10), demaController.getDetails);

export default demaRouter;
