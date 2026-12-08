/**
 * The three sisters of DramaFren, as routes.
 *
 * The envelope is the one every source of this api answers with:
 * `data.seriesList` for a listing, `data.details` for one drama, and
 * the episodes under `data.details.episodeList`.
 */

import type { Request, Response, NextFunction } from "express";
import scraper from "@scrapers/dramafren-family.scraper.js";
import { familySite } from "@configs/dramafren-family.config.js";
import setPayload from "@helpers/setPayload.js";

/** A drama runs long, so the whole of it is read. */
const EPISODE_LIMIT = 300;

const controller = {
  async getSeriesList(req: Request, res: Response, next: NextFunction) {
    try {
      const site = familySite(String(req.params.site));
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const query = String(req.query.q ?? "").trim();

      const seriesList = query
        ? await scraper.search(site.id, query)
        : await scraper.listing(site.id, page);

      res.json(setPayload(res, { data: { seriesList, page, query: query || null } }));
    } catch (error) {
      next(error);
    }
  },

  async getSeriesDetails(req: Request, res: Response, next: NextFunction) {
    try {
      const site = familySite(String(req.params.site));
      const drama = await scraper.drama(site.id, String(req.params.id));

      res.json(
        setPayload(res, {
          data: {
            details: {
              title: drama.title,
              poster: drama.poster,
              seriesPath: drama.id,
              kind: "drama",
              episodeCount: drama.episodes?.length ?? 0,
              episodeList: (drama.episodes ?? []).slice(0, EPISODE_LIMIT),
            },
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },

  async getEpisode(req: Request, res: Response, next: NextFunction) {
    try {
      const site = familySite(String(req.params.site));
      const video = await scraper.video(
        site.id,
        String(req.params.id),
        Number(req.params.episode),
      );

      res.json(
        setPayload(res, {
          data: {
            video,
            // The address of the page the reader came from, so a player
            // that needs a referer has one.
            referer: new URL(
              site.watchPath(String(req.params.id), Number(req.params.episode)),
              site.baseUrl,
            ).toString(),
          },
        }),
      );
    } catch (error) {
      next(error);
    }
  },
};

export default controller;
