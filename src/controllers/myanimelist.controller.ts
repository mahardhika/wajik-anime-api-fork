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
