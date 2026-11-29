import type { Request, Response, NextFunction } from "express";
import atsuScraper from "@scrapers/atsu.scraper.js";
import atsuParser from "@parsers/atsu.parser.js";
import setPayload from "@helpers/setPayload.js";
import errorinCuy from "@helpers/errorinCuy.js";

const atsuController = {
  async getRoot(req: Request, res: Response, next: NextFunction) {
    const routes: IRouteData[] = [
      {
        method: "GET",
        path: "/atsu",
        description: "Atsu.moe sebagai sumber manga dan manhwa",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/atsu/series",
        description: "Daftar judul manga dan manhwa",
        pathParams: [],
        queryParams: [{ key: "page", value: "string", defaultValue: "1", required: false }],
      },
      {
        method: "GET",
        path: "/atsu/series/:id",
        description: "Detail satu judul beserta chapter-nya",
        pathParams: [{ key: "id", value: "string", defaultValue: null, required: true }],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/atsu/chapter/:id",
        description: "Halaman-halaman satu chapter",
        pathParams: [{ key: "id", value: "string", defaultValue: null, required: true }],
        queryParams: [{ key: "manga_id", value: "string", defaultValue: null, required: true }],
      },
    ];

    res.json(
      setPayload(res, {
        message: "Status: OK 🚀",
        data: { routes },
      }),
    );
  },

  /** The catalogue of the books. */
  async getSeriesList(req: Request, res: Response, next: NextFunction) {
    try {
      const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);
      const raw = await atsuScraper.list(page);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil daftar judul",
          data: {
            seriesList: raw.map((item) => atsuParser.seriesItem(item)),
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

      // The catalogue is asked for the book itself, and the chapters
      // of the book are asked for by its id.
      const [catalogue, chapterAnswer] = await Promise.all([
        atsuScraper.list(1),
        atsuScraper.chapters(mangaId, 1),
      ]);

      const raw = catalogue.find((item) => item?.id === mangaId) ?? null;

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil detail judul",
          data: {
            details: atsuParser.details(raw as any, chapterAnswer?.chapters ?? []),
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
      const mangaId = String(req.query.manga_id ?? "").trim();

      if (!chapterId || !mangaId) errorinCuy(404);

      const raw = await atsuScraper.pages(mangaId, chapterId);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil halaman chapter",
          data: {
            details: atsuParser.pages(raw),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },
};

export default atsuController;
