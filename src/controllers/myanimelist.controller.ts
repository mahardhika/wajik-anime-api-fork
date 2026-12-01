import type { Request, Response, NextFunction } from "express";
import myanimelistScraper from "@scrapers/myanimelist.scraper.js";
import setPayload from "@helpers/setPayload.js";
import errorinCuy from "@helpers/errorinCuy.js";

const myanimelistController = {
  async getRoot(req: Request, res: Response, next: NextFunction) {
    const routes: IRouteData[] = [
      {
        method: "GET",
        path: "/myanimelist",
        description: "MyAnimeList sebagai rujukan jenis karya",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/myanimelist/manga/top",
        description: "Manga paling dicari di MyAnimeList",
        pathParams: [],
        queryParams: [
          {
            key: "limit",
            value: "string",
            defaultValue: "300",
            required: false,
          },
        ],
      },
      {
        method: "GET",
        path: "/myanimelist/anime/top",
        description: "Anime paling dicari di MyAnimeList",
        pathParams: [],
        queryParams: [
          {
            key: "limit",
            value: "string",
            defaultValue: "300",
            required: false,
          },
        ],
      },
      {
        method: "GET",
        path: "/myanimelist/kind",
        description: "Apakah sebuah judul serial atau film",
        pathParams: [],
        queryParams: [
          {
            key: "title",
            value: "string",
            defaultValue: null,
            required: true,
          },
        ],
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
   * The manga that the reference holds as the most wanted.
   *
   * The list is the order of the wish of the readers of the
   * reference, and it is what the catalogue of the books that are read
   * is built from: a title of this list that a source does not hold is
   * left out, and the next one is tried.
   */
  /**
   * The anime that the reference holds as the most wanted.
   *
   * The list is read like the list of the manga - and it carries the
   * mark of the reference, which is what the shelves of the catalogue
   * are ordered by.
   */
  async getTopAnime(req: Request, res: Response, next: NextFunction) {
    try {
      const limit = Math.max(1, Math.min(1000, Number.parseInt(String(req.query.limit ?? "300"), 10) || 300));

      const rows = await myanimelistScraper.topAnime(limit);

      if (!rows.length) {
        errorinCuy(503, "the reference did not answer with a list");
      }

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil daftar anime teratas",
          data: {
            seriesList: rows.map((row) => ({
              id: row.id,
              title: row.title,
              rank: row.rank,
              score: row.score,
            })),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  async getTopManga(req: Request, res: Response, next: NextFunction) {
    try {
      const limit = Math.max(1, Math.min(1000, Number.parseInt(String(req.query.limit ?? "300"), 10) || 300));

      const rows = await myanimelistScraper.topManga(limit);

      // An empty list is not an answer: the reference was asked and
      // did not answer (it is slow, and it asks for a pause when there
      // are many of them). So the question is reported as a failure -
      // and a failure is not kept, so the next question is asked again.
      if (!rows.length) {
        errorinCuy(503, "the reference did not answer with a list");
      }

      res.json(
        setPayload(res, {
          message: "Berhasil mengambil daftar manga teratas",
          data: {
            seriesList: rows.map((row) => ({
              id: row.id,
              title: row.title,
              rank: row.rank,
              // The mark of the reference, out of ten.
              score: row.score,
            })),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  /**
   * What a title is, as the reference has it.
   *
   * The answer says whether the reference knew the title at all: a
   * reference that does not know a title says nothing about it, and
   * that is worth telling apart from a reference that says "series".
   */
  async getKind(req: Request, res: Response, next: NextFunction) {
    try {
      const title = String(req.query.title ?? "").trim();

      if (!title) {
        errorinCuy(400, "title is required");
      }

      const answer = await myanimelistScraper.resolveKind(title);

      const payload = setPayload(res, {
        data: { details: answer },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },
};

export default myanimelistController;
