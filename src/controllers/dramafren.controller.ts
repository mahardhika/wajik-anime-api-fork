import type { Request, Response, NextFunction } from "express";
import dramafrenScraper from "@scrapers/dramafren.scraper.js";
import dramafrenParser from "@parsers/dramafren.parser.js";
import { dramafrenSite } from "@configs/dramafren.config.js";
import setPayload from "@helpers/setPayload.js";
import errorinCuy from "@helpers/errorinCuy.js";

/**
 * How many episodes are read for a drama.
 *
 * A drama of the site runs long - ninety episodes and more - and the
 * reader is here to watch it to the end, so the whole of it is read.
 */
const EPISODE_LIMIT = 200;

const dramafrenController = {
  async getRoot(req: Request, res: Response, next: NextFunction) {
    const routes: IRouteData[] = [
      {
        method: "GET",
        path: "/dramafren",
        description: "DramaFren sebagai sumber drama cina",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/dramafren/series",
        description: "Daftar drama",
        pathParams: [],
        queryParams: [{ key: "page", value: "number", defaultValue: "1", required: false }],
      },
      {
        method: "GET",
        path: "/dramafren/episode/:book/:episode",
        description: "Video satu episode",
        pathParams: [
          { key: "book", value: "string", defaultValue: null, required: true },
          { key: "episode", value: "string", defaultValue: null, required: true },
        ],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/dramafren/series/:book",
        description: "Detail satu drama beserta episode-nya",
        pathParams: [{ key: "book", value: "string", defaultValue: null, required: true }],
        queryParams: [],
      },
    ];

    res.json(
      setPayload(res, {
        message: "Status: OK 🚀",
        data: { routes },
      }),
    );
  },

  /** The list of the dramas. */
  async getSeriesList(req: Request, res: Response, next: NextFunction) {
    try {
      const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);

      const raw = await dramafrenScraper.catalog(page);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil daftar drama",
          data: {
            seriesList: raw.map((item) => dramafrenParser.seriesItem(item, dramafrenSite)),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  /**
   * The video of one episode.
   *
   * The site holds the whole list of the episodes of a drama in one
   * answer, and every episode carries its own video - so the list is
   * asked for and the one episode is taken out of it.
   */
  async getEpisode(req: Request, res: Response, next: NextFunction) {
    try {
      const book = String(req.params.book ?? "").trim();
      const episode = String(req.params.episode ?? "").trim();

      if (!book || !episode) errorinCuy(404);

      const episodes = await dramafrenScraper.playlist(book);
      const found = episodes.find((item) => item.id === episode);

      if (!found) errorinCuy(404);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil video episode",
          data: {
            details: {
              id: found.id,
              number: found.number,
              title: found.name,
              sources: found.sources,
            },
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  /** One drama, with its episodes. */
  async getSeriesDetails(req: Request, res: Response, next: NextFunction) {
    try {
      const book = String(req.params.book ?? "").trim();

      if (!book) errorinCuy(404);

      const raw = await dramafrenScraper.drama(book);
      const episodes = raw.episodes.slice(0, EPISODE_LIMIT);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil detail drama",
          data: {
            details: dramafrenParser.details({ ...raw, episodes }, dramafrenSite),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },
};

export default dramafrenController;
