import type { Request, Response, NextFunction } from "express";
import readComicsOnlineScraper from "@scrapers/readcomicsonline.scraper.js";
import readComicsOnlineParser from "@parsers/readcomicsonline.parser.js";
import { readComicsOnlineSite } from "@configs/readcomicsonline.config.js";
import setPayload from "@helpers/setPayload.js";
import errorinCuy from "@helpers/errorinCuy.js";

/**
 * How many chapters are read for a comic.
 *
 * A comic of a long run has hundreds of chapters, and the catalogue
 * keeps the newest ones - so the ask is bigger than the keep, and the
 * rest is never stored.
 */
const CHAPTER_LIMIT = 12;

const readComicsOnlineController = {
  async getRoot(req: Request, res: Response, next: NextFunction) {
    const routes: IRouteData[] = [
      {
        method: "GET",
        path: "/readcomicsonline",
        description: "Read Comics Online sebagai sumber komik",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/readcomicsonline/popular",
        description: "Komik yang paling banyak dibaca",
        pathParams: [],
        queryParams: [
          { key: "limit", value: "number", defaultValue: "100", required: false },
        ],
      },
      {
        method: "GET",
        path: "/readcomicsonline/series",
        description: "Daftar judul komik",
        pathParams: [],
        queryParams: [
          { key: "title", value: "string", defaultValue: null, required: false },
          { key: "limit", value: "number", defaultValue: "24", required: false },
        ],
      },
      {
        method: "GET",
        path: "/readcomicsonline/series/:slug",
        description: "Detail satu komik beserta chapter-nya",
        pathParams: [{ key: "slug", value: "string", defaultValue: null, required: true }],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/readcomicsonline/chapter/:slug/:chapter",
        description: "Halaman-halaman satu chapter",
        pathParams: [
          { key: "slug", value: "string", defaultValue: null, required: true },
          { key: "chapter", value: "string", defaultValue: null, required: true },
        ],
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

  /** The comics that are read the most. */
  async getPopular(req: Request, res: Response, next: NextFunction) {
    try {
      const limit = Math.max(1, Math.min(200, Number.parseInt(String(req.query.limit ?? "100"), 10) || 100));
      const raw = await readComicsOnlineScraper.popular(limit);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil komik populer",
          data: {
            seriesList: raw.map((item) => readComicsOnlineParser.seriesItem(item, readComicsOnlineSite)),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  /** The comics that carry a word in their title. */
  async getSeriesList(req: Request, res: Response, next: NextFunction) {
    try {
      const title = String(req.query.title ?? "").trim();
      const limit = Math.max(1, Math.min(60, Number.parseInt(String(req.query.limit ?? "24"), 10) || 24));

      if (!title) errorinCuy(404);

      const raw = await readComicsOnlineScraper.search(title, limit);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil daftar judul",
          data: {
            seriesList: raw.map((item) => readComicsOnlineParser.seriesItem(item, readComicsOnlineSite)),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  /** One comic, with its chapters. */
  async getSeriesDetails(req: Request, res: Response, next: NextFunction) {
    try {
      const slug = String(req.params.slug ?? "").trim();

      if (!slug) errorinCuy(404);

      const raw = await readComicsOnlineScraper.comic(slug);
      const chapters = raw.chapters.slice(0, CHAPTER_LIMIT);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil detail judul",
          data: {
            details: readComicsOnlineParser.details({ ...raw, chapters }, readComicsOnlineSite),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  /** The pictures of one chapter. */
  async getChapter(req: Request, res: Response, next: NextFunction) {
    try {
      const slug = String(req.params.slug ?? "").trim();
      const chapter = String(req.params.chapter ?? "").trim();

      if (!slug || !chapter) errorinCuy(404);

      const pages = await readComicsOnlineScraper.chapter(slug, chapter);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil halaman chapter",
          data: {
            details: readComicsOnlineParser.pages({ pages }, chapter),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },
};

export default readComicsOnlineController;
