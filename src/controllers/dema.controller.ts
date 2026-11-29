import type { Request, Response, NextFunction } from "express";
import type { HTMLElement } from "node-html-parser";
import * as T from "@interfaces/dema.interface.js";
import demaScraper from "@scrapers/dema.scraper.js";
import demaParser, { parseUploadDate } from "@parsers/dema.parser.js";
import demaConfig from "@configs/dema.config.js";
import setPayload from "@helpers/setPayload.js";
import errorinCuy from "@helpers/errorinCuy.js";

const { baseUrl } = demaConfig;

/**
 * How many pages of the listing of the series are read to learn the
 * franchises of the site.
 *
 * Every card of the catalogue carries the mark of its franchise, so
 * the marks of a listing are the franchises. The newest page names
 * most of them, but not all of them, so a few pages are read.
 */
const FRANCHISE_PAGES = 3;

/**
 * The path of a listing, and of one of its pages.
 *
 * The site reads its filters from the query, and the page number from
 * the "p" of it.
 */
function listingPath(query: Record<string, string>, page: number): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    params.set(key, value);
  }

  if (page > 1) params.set("p", String(page));

  const search = params.toString();

  return search ? `/?${search}` : "/";
}

/**
 * A whole listing, page by page.
 *
 * The site numbers its pages under the grid, and the last of those
 * numbers is the last page.
 */
async function scrapeListing(
  query: Record<string, string>,
  category: string
): Promise<T.IDemaCard[]> {
  const first = await demaScraper.scrapeDOM(listingPath(query, 1));
  const cards = demaParser.parseCards(first, category);
  const totalPages = demaParser.parseTotalPages(first);

  if (totalPages <= 1) return cards;

  const paths = Array.from({ length: totalPages - 1 }, (_, index) =>
    listingPath(query, index + 2)
  );
  const documents = await demaScraper.scrapeAll(paths);

  for (const document of documents) {
    cards.push(...demaParser.parseCards(document, category));
  }

  return cards;
}

/**
 * The franchises the site knows.
 *
 * The marks of the cards name them, and the listing of the series
 * holds the cards of every franchise.
 */
async function scrapeFranchises(): Promise<string[]> {
  const paths = [
    listingPath({}, 1),
    ...Array.from({ length: FRANCHISE_PAGES }, (_, index) =>
      listingPath({ category: "TV Series" }, index + 1)
    ),
  ];

  const documents = await demaScraper.scrapeAll(paths);
  const names = new Set<string>();

  for (const document of documents) {
    for (const name of demaParser.parseFranchises(document)) {
      names.add(name);
    }
  }

  return [...names];
}

/**
 * When a page was uploaded.
 *
 * The listings carry no date, so the date is read from the page
 * itself. A page that cannot be read has no date, and that is not a
 * failure of the request.
 */
async function scrapeAiredAt(slug: string): Promise<string | null> {
  try {
    const document = await demaScraper.scrapeDOM(listingPath({ watch: slug }, 1));

    return parseUploadDate(document);
  } catch {
    return null;
  }
}

/**
 * The films, with the date each of them was uploaded.
 */
async function scrapeMovieList(): Promise<T.IDemaListItem[]> {
  const cards = await scrapeListing({ category: "Movie" }, "Movie");

  const documents = await demaScraper.scrapeAll(
    cards.map((card) => listingPath({ watch: card.slug }, 1))
  );

  return cards.map((card, index) => ({
    title: card.title,
    kind: "movie",
    slug: card.slug,
    franchise: card.franchise,
    category: card.category || "Movie",
    poster: card.poster,
    airedAt: parseUploadDate(documents[index] as HTMLElement),
    // A film is watched in one go.
    episodeCount: 1,
    url: card.url,
  }));
}

/**
 * One franchise: the series, and the newest episode of it.
 */
async function scrapeSeries(name: string): Promise<T.IDemaListItem> {
  const document = await demaScraper.scrapeDOM(listingPath({ franchise: name }, 1));
  const cards = demaParser.parseCards(document, "");
  const newest = cards[0];

  return {
    title: name,
    kind: "series",
    slug: name,
    franchise: name,
    category: "TV Series",
    poster: newest?.poster ?? null,
    airedAt: newest ? await scrapeAiredAt(newest.slug) : null,
    // How many episodes the franchise has is told by the page of the
    // franchise, which counts every page of it.
    episodeCount: null,
    url: demaParser.franchiseUrl(name),
  };
}

const demaController = {
  async getRoot(req: Request, res: Response, next: NextFunction) {
    const routes: IRouteData[] = [
      {
        method: "GET",
        path: "/dema",
        description: "DEMA737CH",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/dema/series",
        description: "Daftar seri dan movie",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/dema/series/{franchise}",
        description: "Episode dari satu seri",
        pathParams: [
          {
            key: "franchise",
            value: "string",
            defaultValue: null,
            required: true,
          },
        ],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/dema/movie",
        description: "Daftar movie",
        pathParams: [],
        queryParams: [],
      },
      {
        method: "GET",
        path: "/dema/post/{slug}",
        description: "Detail episode atau movie",
        pathParams: [
          {
            key: "slug",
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
        data: { routes },
      })
    );
  },

  /**
   * The catalogue: the franchises that are on the site, and the films.
   *
   * A franchise is a series of the catalogue, and its episodes are the
   * pages of its own listing. A film is a title of its own, with one
   * page.
   */
  async getSeriesList(req: Request, res: Response, next: NextFunction) {
    try {
      const [franchises, movies] = await Promise.all([scrapeFranchises(), scrapeMovieList()]);

      const series = await Promise.all(franchises.map((name) => scrapeSeries(name)));

      const payload = setPayload(res, {
        data: { seriesList: [...series, ...movies] },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * The films.
   */
  async getMovieList(req: Request, res: Response, next: NextFunction) {
    try {
      const movies = await scrapeMovieList();

      const payload = setPayload(res, {
        data: { seriesList: movies },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * One franchise: the episodes of it.
   */
  async getSeriesDetails(req: Request, res: Response, next: NextFunction) {
    try {
      // The wildcard holds the name of the franchise, still encoded.
      const raw = String((req.params as Record<string, string>)[0] ?? "");
      const name = decodeURIComponent(raw).replace(/^\/+|\/+$/g, "");

      if (!name) errorinCuy(404);

      const cards = await scrapeListing({ franchise: name }, "");

      if (!cards.length) errorinCuy(404);

      // The listing of a franchise holds its films as well, and a
      // film is a title of its own - so the films are left out of the
      // episodes of the series.
      const episodes = cards.filter((card) => card.category !== "Movie");

      if (!episodes.length) errorinCuy(404);

      const newest = episodes[0] as T.IDemaCard;

      // The newest episode says when the series aired last.
      const airedAt = await scrapeAiredAt(newest.slug);

      const episodeList: T.IDemaEpisode[] = episodes.map((card) => ({
        episodeNumber: card.episodeNumber,
        title: card.title,
        slug: card.slug,
        poster: card.poster,
        // A listing carries no date of its episodes.
        airedAt: null,
        category: card.category,
        url: card.url,
      }));

      const details: T.IDemaSeriesDetails = {
        title: name,
        kind: "series",
        franchise: name,
        poster: newest.poster,
        synopsis: { paragraphList: [] },
        airedAt,
        episodeCount: episodeList.length,
        episodeList,
      };

      const payload = setPayload(res, {
        data: { episodeList, details },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * One episode or one film.
   */
  async getDetails(req: Request, res: Response, next: NextFunction) {
    try {
      // The wildcard holds the slug of the page, still encoded.
      const raw = String((req.params as Record<string, string>)[0] ?? "");
      const slug = decodeURIComponent(raw).replace(/^\/+|\/+$/g, "");

      if (!slug) errorinCuy(404);

      const document = await demaScraper.scrapeDOM(listingPath({ watch: slug }, 1));
      const details = demaParser.parseDetails(document, slug);

      const payload = setPayload(res, {
        data: { details },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },
};

export default demaController;
