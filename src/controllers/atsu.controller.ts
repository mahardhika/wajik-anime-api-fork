import type { Request, Response, NextFunction } from "express";
import atsuScraper from "@scrapers/atsu.scraper.js";
import atsuParser, { isComic } from "@parsers/atsu.parser.js";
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
        queryParams: [
          { key: "page", value: "string", defaultValue: "1", required: false },
          { key: "title", value: "string", defaultValue: null, required: false },
          {
            key: "titles",
            value: "string",
            defaultValue: null,
            required: false,
          },
        ],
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
      // A title is asked for by being searched for: the catalogue of
      // the site is a search engine, so the books that carry the word
      // are the answer.
      const title = String(req.query.title ?? "").trim();

      // Many titles are asked for in one question - the site puts a
      // wall in front of itself when there are many questions.
      const many = String(req.query.titles ?? "").trim();

      if (many) {
        let wanted: string[] = [];

        try {
          wanted = JSON.parse(many);
        } catch {
          wanted = many.split("|").map((part) => part.trim()).filter(Boolean);
        }

        const groups = await atsuScraper.searchMany(Array.isArray(wanted) ? wanted : []);

        res.json(
          setPayload(res, {
            message: "Berhasil mencari judul",
            data: {
              seriesList: groups.map((items, index) => ({
                title: String((wanted as string[])[index] ?? ""),
                books: items.filter((item) => isComic(item) && item?.isAdult !== true).map((item) => atsuParser.seriesItem(item)),
              })),
            },
          }),
        );
        return;
      }

      const raw = title
        ? await atsuScraper.search(title)
        : await atsuScraper.list(page);

      // A novel is not a comic, and a book for grown readers is not
      // put in the grid - so both are left out of the catalogue of
      // comics that the site holds.
      const comics = raw.filter((item) => isComic(item) && item?.isAdult !== true);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil daftar judul",
          data: {
            seriesList: comics.map((item) => atsuParser.seriesItem(item)),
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

      // The book is asked for by its own id - the site has a page for
      // it, and that page carries the summary, the genres and the
      // newest and the oldest chapters of it.
      const page = await atsuScraper.page(mangaId);

      if (!page) errorinCuy(404);

      // The page of the site leaves the chapters in between out of it,
      // so the whole list of them is asked for from the paged door of
      // the api - and the chapters of that page are used only when
      // that door stays shut.
      const chapters = await atsuScraper.allChapters(mangaId);

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil detail judul",
          data: {
            details: atsuParser.details(
              page as any,
              chapters.length ? chapters : page.chapters ?? [],
            ),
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
