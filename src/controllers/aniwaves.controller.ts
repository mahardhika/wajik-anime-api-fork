import type { Request, Response, NextFunction } from "express";
import aniwavesScraper from "@scrapers/aniwaves.scraper.js";
import aniwavesParser from "@parsers/aniwaves.parser.js";
import aniwavesConfig from "@configs/aniwaves.config.js";
import setPayload from "@helpers/setPayload.js";
import errorinCuy from "@helpers/errorinCuy.js";
import type * as T from "@interfaces/aniwaves.interface.js";

const { baseUrl } = aniwavesConfig;

/**
 * The letters of the index of the site.
 *
 * The site keeps its whole catalogue in one index, and the index is
 * split by the first letter of the name of the title.
 */
const LETTERS = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
  "K",
  "L",
  "M",
  "N",
  "O",
  "P",
  "Q",
  "R",
  "S",
  "T",
  "U",
  "V",
  "W",
  "X",
  "Y",
  "Z",
  "0-9",
];

/**
 * Do many things at once, but not all at once.
 *
 * The site is a small one, and a flood of requests is answered with
 * a refusal. So the work is spread over a few workers.
 */
async function mapLimit<T>(
  items: string[],
  limit: number,
  worker: (item: string) => Promise<T | null>,
): Promise<(T | null)[]> {
  const results: (T | null)[] = new Array(items.length).fill(null);
  let cursor = 0;

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = cursor++;

      if (index >= items.length) return;

      try {
        results[index] = await worker(items[index] as string);
      } catch {
        // One page that is not there does not stop the others.
        results[index] = null;
      }
    }
  });

  await Promise.all(runners);

  return results;
}

const aniwavesController = {
  async getRoot(req: Request, res: Response, next: NextFunction) {
    const routes: IRouteData[] = [
      {
        method: "GET",
        path: "/aniwaves",
        description: "Aniwaves",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/aniwaves/home",
        description: "Judul yang baru saja rilis",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/aniwaves/series",
        description: "Daftar semua judul",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/aniwaves/series/{animeId}",
        description: "Detail judul beserta daftar episodenya",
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
      {
        method: "GET",
        path: "/aniwaves/post/{animeId}",
        description: "Detail judul beserta server media episodenya",
        pathParams: [
          {
            key: "animeId",
            value: "string",
            defaultValue: null,
            required: true,
          },
        ],
        queryParams: [
          {
            key: "ep",
            value: "string",
            defaultValue: null,
            required: false,
          },
        ],
      },
    ];

    res.json(
      setPayload(res, {
        message: "Status: OK 🚀",
        data: { routes },
      }),
    );
  },

  /**
   * The titles that just got a new episode.
   *
   * The home page of the site shows the newest titles, and every
   * one of them carries the number of the episodes that are out.
   */
  async getHome(req: Request, res: Response, next: NextFunction) {
    try {
      const document = await aniwavesScraper.scrapeDOM("/home");
      const recentEpisodeList = aniwavesParser.parseCards(document);

      const payload = setPayload(res, {
        data: { recentEpisodeList },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * The catalogue: every title of the site.
   *
   * The site keeps its catalogue in one index, split by the first
   * letter of the name of the title, and the newest titles are at
   * the top of the list of everything. So the index is read first -
   * the whole catalogue - and the newest titles are put in front of
   * it, so that the first titles of the list are the ones a reader
   * would look for.
   */
  async getSeriesList(req: Request, res: Response, next: NextFunction) {
    try {
      const groups = await mapLimit<T.IAniwavesCard[]>(LETTERS, 6, async (letter: string) => {
        const document = await aniwavesScraper.scrapeDOM(`/az-list/${letter}`);

        return aniwavesParser.parseCards(document);
      });

      const newest = await aniwavesScraper
        .scrapeDOM("/updated")
        .then((document) => aniwavesParser.parseCards(document))
        .catch(() => [] as T.IAniwavesCard[]);

      const seriesList: T.IAniwavesCard[] = [];
      const seen = new Set<string>();

      for (const card of [...newest, ...groups.flatMap((group) => group ?? [])]) {
        if (!card?.animeId || seen.has(card.animeId)) continue;

        seen.add(card.animeId);
        seriesList.push(card);
      }

      if (!seriesList.length) {
        errorinCuy(404);
      }

      const payload = setPayload(res, {
        data: { seriesList },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * One title: its information, and the list of its episodes.
   *
   * The list of the episodes is not in the page of the title: the
   * site asks for it with a call of its own, and so does this.
   */
  async getSeriesDetails(req: Request, res: Response, next: NextFunction) {
    try {
      const animeId = String((req.params as Record<string, string>).animeId ?? "").trim();

      if (!/^\d+$/.test(animeId)) {
        errorinCuy(404);
      }

      const [document, episodeDocument] = await Promise.all([
        aniwavesScraper.scrapeWatchPage(animeId),
        aniwavesScraper.scrapeEpisodeList(animeId),
      ]);

      const episodeList = aniwavesParser.parseEpisodes(episodeDocument);
      const newest = episodeList[episodeList.length - 1] ?? null;

      const details = aniwavesParser.parseDetails(
        document,
        animeId,
        episodeList,
        [],
        newest,
      );

      const payload = setPayload(res, {
        data: { episodeList, details },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * One title, with the media of one of its episodes.
   *
   * The servers of an episode are not in the page of the title: they
   * are asked for with a call of their own, and so is the address of
   * every server. The address is asked for once per kind of language
   * - the first server of each kind - because the address is short
   * lived and the site is a small one.
   */
  async getDetails(req: Request, res: Response, next: NextFunction) {
    try {
      const animeId = String((req.params as Record<string, string>).animeId ?? "").trim();

      if (!/^\d+$/.test(animeId)) {
        errorinCuy(404);
      }

      const wanted = String((req.query as Record<string, unknown>).ep ?? "").trim();

      const [document, episodeDocument] = await Promise.all([
        aniwavesScraper.scrapeWatchPage(animeId),
        aniwavesScraper.scrapeEpisodeList(animeId),
      ]);

      const episodeList = aniwavesParser.parseEpisodes(episodeDocument);
      const episode =
        episodeList.find((entry) => entry.episodeNumber === wanted) ??
        episodeList[episodeList.length - 1] ??
        null;

      const serverList = aniwavesParser.parseServers(
        await aniwavesScraper.scrapeServerList(
          animeId,
          episode?.episodeNumber ?? "1",
        ),
      );

      // The first server of every kind of language is asked for its
      // address; the others keep their token for later.
      const asked = new Set<string>();

      const firsts = serverList.filter((server) => {
        if (!server.type || asked.has(server.type)) return false;

        asked.add(server.type);

        return true;
      });

      await Promise.all(
        firsts.map(async (server) => {
          server.url = await aniwavesScraper.scrapeSourceUrl(server.linkId);
        }),
      );

      // The address of the player page lives for a short while only,
      // and the playlist behind it is asked for now - while the episode
      // is wanted - and not when the catalogue is written.
      const pageUrl = serverList.find((server) => server.url)?.url ?? null;
      const playlist = pageUrl
        ? await aniwavesScraper.resolveStreamUrl(pageUrl)
        : null;

      const details = aniwavesParser.parseDetails(
        document,
        animeId,
        episodeList,
        serverList,
        episode,
      );

      if (playlist) {
        details.streamingUrl = playlist;
      }

      const payload = setPayload(res, {
        data: { details },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },
};

export default aniwavesController;
