import type { Request, Response, NextFunction } from "express";
import anoboyScraper from "@scrapers/anoboy.scraper.js";
import anoboyWpScraper from "@scrapers/anoboy-wp.scraper.js";
import anoboySeriesParser, {
  episodeLinksOf,
  postSlugOf,
} from "@parsers/anoboy-series.parser.js";
import anoboyParser, { parseAnoboyDate } from "@parsers/anoboy.parser.js";
import anoboyConfig from "@configs/anoboy.config.js";
import setPayload from "@helpers/setPayload.js";
import errorinCuy from "@helpers/errorinCuy.js";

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
   * The catalogue: the series that are airing, and the films.
   *
   * The schedule says which series air and when, the site's api says
   * which series a post belongs to, and the api also holds the date
   * of every post - so three requests answer for the whole
   * catalogue.
   */
  async getSeriesList(req: Request, res: Response, next: NextFunction) {
    try {
      // A search of the site. The page the site shows for one is filled
      // by the browser and carries no result, so the api of the install
      // is asked instead, and its hits are put in the shape the listing
      // of the source uses - one entry per series, one per film.
      const query = String(req.query.q ?? "").trim();

      if (query) {
        const hits = await anoboyWpScraper.scrapeSearch(query, 100);

        const seriesList = hits
          .map((hit) => {
            const url = String(hit.url ?? "");
            let path = url;

            try {
              path = new URL(url).pathname;
            } catch {
              /* the site always answers with a full address */
            }

            path = path.endsWith("/") ? path : `${path}/`;

            return {
              // The api answers the title as a plain string here, and
              // as an object on the post endpoints - both are read.
              title: String(
                typeof hit.title === "string"
                  ? hit.title
                  : hit.title?.rendered ?? "",
              ).replace(/<[^>]+>/g, "")
                .trim(),
              seriesPath: path,
              poster: null,
              kind: path.includes("/anime-movie/") ? "movie" : "series",
            };
          })
          .filter((card) => card.title && card.seriesPath);

        // The site writes one post per episode, so a search is mostly
        // episode posts. The series are the ones without that word, and
        // they are what a reader means by a title - unless there is no
        // series at all, in which case the episodes are still worth
        // showing rather than an empty answer.
        // A post whose address ends in "-download" is the download
        // copy, not the series this site streams - it has no episode
        // page to pull from, so it is not an answer to a request.
        const isEpisode = (card: { title: string; seriesPath: string }) =>
          /\bepisode\b/i.test(card.title) || /-episode-\d/i.test(card.seriesPath);
        // The download copy and the episodes are not what a reader
        // means by a title, and the download copy has no episode page
        // to pull from, so both are left out.
        const seriesCards = seriesList.filter(
          (card) => !isEpisode(card) && !/-download\/?$/i.test(card.seriesPath),
        );
        const picked = (seriesCards.length ? seriesCards : seriesList).slice(0, 20);

        res.json(
          setPayload(res, { data: { seriesList: picked.slice(0, 20), page: 1, query } }),
        );

        return;
      }

      const [scheduleDocument, movieDocument, moviePosts] = await Promise.all([
        anoboyScraper.scrapeDOM("/", baseUrl),
        anoboyScraper.scrapeDOM("/anime-movie/", baseUrl),
        anoboyWpScraper.scrapeCategoryPosts(41, 30),
      ]);

      // The films are listed apart from the series, and each one is a
      // post of its own. Their posters are on that listing, and their
      // dates are in the api of the site.
      const movieCards = anoboyParser.parseList(movieDocument);
      const dateBySlug = new Map(moviePosts.map((p) => [p.slug, p.date]));

      const movies = movieCards
        .filter((card) => card.kind === "movie")
        .map((card) => {
          const slug = card.animeId.split("/").pop() ?? "";

          return {
            title: card.title.replace(/^Movie\s+/i, "").trim() || card.title,
            seriesPath: `/${card.animeId}/`,
            poster: card.poster,
            airedAt: parseAnoboyDate(dateBySlug.get(slug) ?? null),
          };
        });

      const seriesList = anoboySeriesParser.parseSeriesList(scheduleDocument, movies);

      const payload = setPayload(res, {
        data: { seriesList },
      });

      res.json(payload);
    } catch (error) {
      next(error);
    }
  },

  /**
   * One series: its episodes, and when each of them aired.
   */
  async getSeriesDetails(req: Request, res: Response, next: NextFunction) {
    try {
      // The path of the series page, as the schedule writes it.
      const params = req.params as unknown as Record<string, string | string[]>;
      const raw = String(
        params.splat ??
          params[0] ??
          [params.year, params.month, params.slug].filter(Boolean).join("/") ?? "",
      );
      const seriesPath = `/${decodeURIComponent(raw).replace(/^\/+|\/+$/g, "")}/`;

      // The page of the series: it lists the episodes.
      const seriesDocument = await anoboyScraper.scrapeDOM(seriesPath, baseUrl);

      const episodePaths = episodeLinksOf(seriesDocument);
      const newestPath = episodePaths[0];

      if (!newestPath) {
        errorinCuy(404);
      }

      // The newest episode says which category the series is, and the
      // api of the site holds the date of every post in it.
      const newestSlug = postSlugOf(newestPath);
      const newestPost = await anoboyWpScraper.scrapePostBySlug(newestSlug);

      const categoryId = newestPost?.categories?.[0];

      if (!categoryId) {
        errorinCuy(404);
      }

      const [categories, posts] = await Promise.all([
        anoboyWpScraper.scrapeCategoriesByIds([categoryId]),
        anoboyWpScraper.scrapeCategoryPosts(categoryId, 20),
      ]);

      const category = categories[0];

      // The page of the category, for the poster.
      const categoryDocument = category?.slug
        ? await anoboyScraper.scrapeDOM(`/${category.slug}/`, baseUrl).catch(() => null)
        : null;

      const details = anoboySeriesParser.parseSeriesDetail(
        seriesDocument,
        category,
        posts,
        categoryDocument,
        seriesPath
      );

      const payload = setPayload(res, {
        data: { details },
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
      const params = req.params as unknown as Record<string, string | string[]>;
      const raw = String(
        params.splat ??
          params[0] ??
          [params.year, params.month, params.slug].filter(Boolean).join("/") ?? "",
      );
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
