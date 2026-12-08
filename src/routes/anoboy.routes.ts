import { Router } from "express";
import { serverCache } from "@middlewares/cache.js";
import anoboyController from "@controllers/anoboy.controller.js";

const anoboyRouter = Router();

anoboyRouter.get("/", anoboyController.getRoot);
anoboyRouter.get("/home", serverCache(10), anoboyController.getHome);
anoboyRouter.get("/schedule", serverCache(10), anoboyController.getSchedule);
anoboyRouter.get("/movie", serverCache(10), anoboyController.getMovies);
anoboyRouter.get("/episode", serverCache(10), anoboyController.getEpisodes);
// The id carries slashes - it is "year/month/slug" - so the route
// takes the rest of the path rather than one segment.
anoboyRouter.get("/post/*", serverCache(10), anoboyController.getDetails);
anoboyRouter.get("/series", serverCache(10), anoboyController.getSeriesList);
// The id carries slashes - it is "year/month/slug" - so the route
// takes the rest of the path rather than one segment. Express 5 needs
// the wildcard to be named, and the handler reads it from the params.
// Tiga potong: tahun, bulan, lalu slug. Ini tidak bergantung pada
// bentuk wildcard yang berbeda tiap versi express.
anoboyRouter.get(
  "/series/:year/:month/:slug",
  serverCache(10),
  anoboyController.getSeriesDetails,
);

export default anoboyRouter;
