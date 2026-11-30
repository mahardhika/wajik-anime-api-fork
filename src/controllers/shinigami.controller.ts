import type { Request, Response, NextFunction } from "express";
import shinigamiScraper from "@scrapers/shinigami.scraper.js";
import shinigamiParser from "@parsers/shinigami.parser.js";
import shinigamiConfig, { shinigamiSite } from "@configs/shinigami.config.js";
import setPayload from "@helpers/setPayload.js";
import errorinCuy from "@helpers/errorinCuy.js";

const { baseUrl } = shinigamiConfig;

/**
 * How many chapters are read for a book.
 *
 * A book of a thousand chapters is read from its newest end, and the
 * catalogue keeps the newest ones - so the ask is bigger than the
 * keep, and the rest is never stored.
 */
const CHAPTER_LIMIT = 12;

const shinigamiController = {
  async getRoot(req: Request, res: Response, next: NextFunction) {
    const routes: IRouteData[] = [
      {
        method: "GET",
        path: "/shinigami",
        description: "Shinigami sebagai sumber manga dan manhwa",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/shinigami/series",
        description: "Daftar judul manga dan manhwa",
        pathParams: [],
        queryParams: [
          { key: "page", value: "string", defaultValue: "1", required: false },
          { key: "title", value: "string", defaultValue: null, required: false },
        ],
      },
      {
        method: "GET",
        path: "/shinigami/series/:id",
        description: "Detail satu judul beserta chapter-nya",
        pathParams: [{ key: "id", value: "string", defaultValue: null, required: true }],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/shinigami/chapter/:id",
        description: "Halaman-halaman satu chapter",
        pathParams: [{ key: "id", value: "string", defaultValue: null, required: true }],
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

  /** The listing of the books. */
  async getSeriesList(req: Request, res: Response, next: NextFunction) {
    try {
      const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);
      // A title is asked for by being searched for: the books that
      // carry the word are the answer.
      const title = String(req.query.title ?? "").trim();

      const raw = title
        ? await shinigamiScraper.search(title)
        : await shinigamiScraper.list(page);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil daftar judul",
          data: {
            seriesList: raw.map((item) => shinigamiParser.seriesItem(item, shinigamiSite)),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  /** One book, with its chapters. */
  async getSeriesDetails(req: Request, res: Response, next: NextFunction) {
    try {
      const mangaId = String(req.params.id ?? "").trim();

      if (!mangaId) errorinCuy(404);

      const [raw, chapters] = await Promise.all([
        shinigamiScraper.detail(mangaId),
        shinigamiScraper.chapters(mangaId, CHAPTER_LIMIT),
      ]);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil detail judul",
          data: {
            details: shinigamiParser.details(raw, chapters, shinigamiSite),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  /** The pages of one chapter. */
  async getChapter(req: Request, res: Response, next: NextFunction) {
    try {
      const chapterId = String(req.params.id ?? "").trim();

      if (!chapterId) errorinCuy(404);

      const raw = await shinigamiScraper.pages(chapterId);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil halaman chapter",
          data: {
            details: shinigamiParser.pages(raw),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },
};

export default shinigamiController;
