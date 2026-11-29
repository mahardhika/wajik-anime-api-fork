import type { HTMLElement } from "node-html-parser";
import { absoluteUrl, parseAnoboyDate, parseEpisodeNumber } from "@parsers/anoboy.parser.js";
import type { WpCategory, WpPost } from "@scrapers/anoboy-wp.scraper.js";

/**
 * The catalogue of the site.
 *
 * The site is a blog: every episode and every film is a post, and a
 * series is a page that lists its episodes. So a series is found by
 * reading that page, and the date of every episode comes from the
 * site's own api - which holds the date, and which the pages
 * themselves do not.
 */

/**
 * A series of the catalogue.
 */
export interface IAnoboySeries {
  title: string;
  /** The path of the series page: "/2017/09/black-clover/". */
  seriesPath: string;
  /** The day it airs, as the schedule writes it. */
  airingDay: string | null;
  airingTime: string | null;
  kind: "movie" | "episode";
  /** The date of the newest episode; a film has one of its own. */
  airedAt: string | null;
  poster: string | null;
}

export interface IAnoboySeriesEpisode {
  episodeNumber: string;
  title: string;
  postId: number;
  /** The path of the post on the site. */
  postPath: string;
  airedAt: string | null;
}

export interface IAnoboySeriesDetail {
  title: string;
  seriesPath: string;
  kind: "movie" | "episode";
  poster: string | null;
  synopsis: string | null;
  /** The date of the newest episode. */
  airedAt: string | null;
  episodeCount: number;
  episodeList: IAnoboySeriesEpisode[];
}

/**
 * The path of a post on the site, from its url.
 */
export function postPathOf(link: string): string {
  const match = link.match(/\/(\d{4}\/\d{2}\/[^/?#]+)\/?/);

  return match ? `/${match[1]}/` : "";
}

/**
 * The slug of a post, from its url.
 */
export function postSlugOf(link: string): string {
  const match = link.match(/\/(\d{4}\/\d{2}\/[^/?#]+)\/?/);
  const path = match?.[1] ?? "";

  return path.split("/").pop() ?? "";
}

/**
 * The order of a post in time, read from its url.
 *
 * The address of a post carries the year and the month it was
 * posted in, and that is enough to tell which of two posts is the
 * newer one - which the order on the page does not always say,
 * because a series page lists a special among its episodes.
 */
export function postRecency(path: string): number {
  const match = path.match(/\/(\d{4})\/(\d{2})\//);

  if (!match) return 0;

  return Number(match[1]) * 100 + Number(match[2]);
}

/**
 * The episode links of a series page, newest first.
 *
 * The page also carries links to other series - the sidebar holds
 * the episodes that just aired everywhere - and those are newer than
 * the episodes of this series. So only the list of the series itself
 * is read, and the rest of the page is left alone.
 */
export function episodeLinksOf(document: HTMLElement): string[] {
  const own = document.querySelectorAll("ul.lcp_catlist a[href]");
  const links = own.length ? own : document.querySelectorAll("a[href]");

  const out: string[] = [];
  const seen = new Set<string>();

  for (const link of links) {
    const href = link.getAttribute("href") || "";
    if (!/episode/i.test(href)) continue;

    const path = postPathOf(href);
    if (!path || seen.has(path)) continue;

    seen.add(path);
    out.push(path);
  }

  // The newest first: the page does not always list them in order.
  return out.sort((a, b) => postRecency(b) - postRecency(a));
}

const anoboySeriesParser = {
  /**
   * The series that are airing.
   *
   * The site's own schedule is a table of a title, the day it airs
   * and the hour, and it links to the page of each series. That
   * table is the answer to "what is airing", and it is one page.
   */
  parseSeriesList(
    scheduleDocument: HTMLElement,
    movies: {
      title: string;
      seriesPath: string;
      poster: string | null;
      airedAt: string | null;
    }[] = [],
  ): IAnoboySeries[] {
    const table =
      scheduleDocument.querySelector("#jadwal table") ||
      scheduleDocument.querySelector("table");

    if (!table) return [];

    const out: IAnoboySeries[] = [];
    const seen = new Set<string>();

    for (const row of table.querySelectorAll("tr")) {
      const cells = row.querySelectorAll("td");
      if (cells.length < 3) continue;

      const title = cells[0]?.text?.trim() || "";
      const day = cells[1]?.text?.trim() || "";
      const time = cells[2]?.text?.trim() || "";

      if (!title || !day) continue;

      const href = cells[0]?.querySelector("a")?.getAttribute("href") || "";
      const seriesPath = postPathOf(href);

      if (!seriesPath || seen.has(seriesPath)) continue;
      seen.add(seriesPath);

      out.push({
        title,
        seriesPath,
        airingDay: day,
        airingTime: time,
        kind: "episode",
        airedAt: null,
        poster: null,
      });
    }

    // The films. Each one is a post of its own, so each one is an
    // entry with a single episode.
    for (const movie of movies) {
      if (!movie.seriesPath) continue;

      out.push({
        title: movie.title,
        seriesPath: movie.seriesPath,
        airingDay: null,
        airingTime: null,
        kind: "movie",
        airedAt: movie.airedAt,
        poster: movie.poster,
      });
    }

    return out;
  },

  /**
   * One series: its episodes, and when each of them aired.
   */
  parseSeriesDetail(
    seriesDocument: HTMLElement,
    category: WpCategory | undefined,
    posts: WpPost[],
    categoryDocument: HTMLElement | null,
    seriesPath: string,
  ): IAnoboySeriesDetail {
    const episodeList: IAnoboySeriesEpisode[] = posts.map((post) => {
      const rawTitle = (post.title?.rendered ?? "").replace(/<[^>]+>/g, "").trim();

      return {
        episodeNumber: parseEpisodeNumber(rawTitle),
        title: rawTitle,
        postId: post.id,
        postPath: postPathOf(post.link),
        airedAt: parseAnoboyDate(post.date),
      };
    });

    // The poster is the image of the first card of the series page.
    const poster = absoluteUrl(
      categoryDocument?.querySelector(".amv img")?.getAttribute("src") ||
        categoryDocument?.querySelector(".amv img")?.getAttribute("data-src")
    );

    const heading = seriesDocument.querySelector("h1")?.text?.trim() || "";

    const synopsis = (category?.description ?? "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\\s+/g, " ")
      .trim();

    const newest = episodeList[0];

    return {
      title: heading.replace(/Subtitle Indonesia/i, "").trim() || category?.name || "",
      seriesPath,
      kind: category?.slug === "anime-movie" ? "movie" : "episode",
      poster,
      synopsis: synopsis || null,
      airedAt: newest?.airedAt ?? null,
      episodeCount: episodeList.length,
      episodeList,
    };
  },
};

export default anoboySeriesParser;
