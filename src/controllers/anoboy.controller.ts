import type { Request, Response, NextFunction } from "express";
import anoboyScraper from "@scrapers/anoboy.scraper.js";
import anoboyParser from "@parsers/anoboy.parser.js";
import anoboyConfig from "@configs/anoboy.config.js";
import setPayload from "@helpers/setPayload.js";

const { baseUrl } = anoboyConfig;

/**
 * The id of a post is its year, its month and its slug, so it has to
 * be handed back as it is.
 */
function postPath(animeId: string): string {
  // The id is "year/month/slug", and the slug may hold characters
  // that have to be encoded to travel in a path.
  const encoded = animeId
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");

  return `/${encoded}/`;
}

const anoboyController = {
  async getRoot(req: Request, res: Response, next: NextFunction) {
    const routes: IRouteData[] = [
      {
        method: "GET",
        path: "/anoboy",
        description: "Anoboy",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/anoboy/home",
        description: "Episode dan movie yang baru saja rilis",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/anoboy/schedule",
        description: "Jadwal update anime per hari",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/anoboy/movie",
        description: "Daftar movie",
        pathParams: [],
        queryParams: [
          {
            key: "page",
            value: "string",
            defaultValue: null,
            required: false,
          },
        ],
      },
      {
        method: "GET",
        path: "/anoboy/episode",
        description: "Daftar episode",
        pathParams: [],
        queryParams: [
          {
            key: "page",
            value: "string",
            defaultValue: null,
            required: false,
          },
        ],
      },
      {
        method: "GET",
        path: "/anoboy/post/{animeId}",
        description: "Detail episode atau movie (year/month/slug)",
        pathParams: [
          {
            key: "animeId",
            value: "string",
            defaultValue: null,
            required: true,
          },
        ],
        queryParams: [],
      },
    ];

    res.json(
      setPayload(res, {
        message: "Status: OK 🚀",
        data: { routes },
      })
    );
  },

  /**
   * The posts that just went up: the episodes that aired, and the
   * movies that were posted.
   */
  async getHome(req: Request, res: Response, next: NextFunction) {
    try {
      const document = await anoboyScraper.scrapeDOM("/", baseUrl);
      const list = anoboyParser.parseList(document);

      const recentEpisodeList = list.filter((item) => item.kind === "episode");
      const recentMovieList = list.filter((item) => item.kind === "movie");

      const payload = setPayload(res, {
        data: { recentEpisodeList, recentMovieList },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * The airing chart.
   */
  async getSchedule(req: Request, res: Response, next: NextFunction) {
    try {
      const document = await anoboyScraper.scrapeDOM("/", baseUrl);
      const scheduleList = anoboyParser.parseSchedule(document);

      const payload = setPayload(res, {
        data: { scheduleList },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * The movies.
   */
  async getMovies(req: Request, res: Response, next: NextFunction) {
    try {
      const page = req.query.page ? Number(req.query.page) : 1;
      // The category redirects to /anime-movie/, and the scraper does
      // not follow redirects, so the path it lands on is the one used.
      const pathname = page > 1 ? `/anime-movie/page/${page}/` : "/anime-movie/";

      const document = await anoboyScraper.scrapeDOM(pathname, baseUrl);
      const list = anoboyParser.parseList(document);
      const movieList = list.filter((item) => item.kind === "movie");

      const payload = setPayload(res, {
        data: { movieList },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * The episodes that aired.
   */
  async getEpisodes(req: Request, res: Response, next: NextFunction) {
    try {
      const page = req.query.page ? Number(req.query.page) : 1;
      const pathname = page > 1 ? `/page/${page}/` : "/";

      const document = await anoboyScraper.scrapeDOM(pathname, baseUrl);
      const list = anoboyParser.parseList(document);
      const episodeList = list.filter((item) => item.kind === "episode");

      const payload = setPayload(res, {
        data: { episodeList },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * One episode or one movie.
   */
  async getDetails(req: Request, res: Response, next: NextFunction) {
    try {
      // The wildcard holds the whole id, still encoded.
      const raw = String((req.params as Record<string, string>)[0] ?? "");
      const animeId = decodeURIComponent(raw).replace(/^\/+|\/+$/g, "");
      const pathname = postPath(animeId);

      const document = await anoboyScraper.scrapeDOM(pathname, baseUrl);
      const details = anoboyParser.parseDetails(document, pathname);

      const payload = setPayload(res, {
        data: { details },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },
};

export default anoboyController;
