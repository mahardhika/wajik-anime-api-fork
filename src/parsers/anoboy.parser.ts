import * as T from "@interfaces/anoboy.interface.js";
import type { HTMLElement } from "node-html-parser";
import errorinCuy from "@helpers/errorinCuy.js";
import anoboyConfig from "@configs/anoboy.config.js";

const { baseUrl } = anoboyConfig;

/**
 * The months, in Indonesian, as the site writes them.
 *
 * The site dates its posts in Indonesian ("29 November,2026"), and the
 * year sometimes is missing - a post from this year is written with
 * the month and the day alone. So a date is read as a day, a month
 * name and a year, and the year falls back to the current one.
 */
const MONTHS: Record<string, number> = {
  januari: 1,
  februari: 2,
  maret: 3,
  mei: 5,
  april: 4,
  agustus: 8,
  juli: 7,
  juni: 6,
  oktober: 10,
  september: 9,
  november: 11,
  desember: 12,
};

const MONTH_NAMES = Object.keys(MONTHS).join("|");

/**
 * A date in any of the shapes the site writes it.
 *
 *   "29 November,2026"        -> an Indonesian date
 *   "22 Januari 2007"        -> an Indonesian date with spaces
 *   "2026-11-28"              -> an ISO date
 *   "2026-11-28T17:05:29+00:00" -> an ISO stamp
 */
export function parseAnoboyDate(raw: string | null | undefined): string | null {
  if (!raw) return null;

  const text = raw.trim();
  if (!text) return null;

  const indonesian = text.match(
    new RegExp(`(\\d{1,2})\\s+(${MONTH_NAMES})\\s*,?\\s*(\\d{4})?`, "i")
  );

  if (indonesian) {
    const day = Number(indonesian[1] ?? 0);
    const month = MONTHS[(indonesian[2] ?? "").toLowerCase()];
    const year = Number(indonesian[3]) || new Date().getFullYear();

    if (!month || !day) return null;

    const stamp = Date.UTC(year, month - 1, day);

    return Number.isFinite(stamp) ? new Date(stamp).toISOString() : null;
  }

  const stamp = Date.parse(text);

  return Number.isFinite(stamp) ? new Date(stamp).toISOString() : null;
}

/**
 * An address the web can load.
 *
 * The site writes its images as a path ("/img/upload/..."), and a
 * path alone is not an address: the reader's browser would ask
 * their own server for it, and get nothing. So a path is joined to
 * the site it belongs to.
 */
export function absoluteUrl(src: string | null | undefined): string | null {
  const value = (src ?? "").trim();

  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;

  return `${baseUrl}${value.startsWith("/") ? "" : "/"}${value}`;
}

/**
 * The episode number in a title.
 *
 *   "Black Clover Season 2 Episode 9" -> "9"
 *   "Movie 5 Centimeters Per Second"  -> "" (it is a movie)
 */
export function parseEpisodeNumber(title: string): string {
  const match = title.match(/episode\s*(\d+)/i);

  return match?.[1] || "";
}

/**
 * A post id.
 *
 * The site addresses a post as /year/month/slug/, so the id is the
 * three parts joined - and the year and month are part of the id,
 * because a slug alone is not unique across years.
 */
export function buildPostId(href: string): string {
  const match = href.match(/\/(\d{4})\/(\d{2})\/([^/?#]+)/);

  if (!match) return "";

  return `${match[1]}/${match[2]}/${match[3]}`;
}

/**
 * Is this post a movie?
 *
 * The site titles a movie "Movie <name>" and an episode
 * "<name> Episode <n>".
 */
export function postKind(title: string): "movie" | "episode" {
  return /episode\s*\d+/i.test(title) ? "episode" : "movie";
}

/**
 * The days, in Indonesian, as the schedule table writes them.
 */
const DAYS: Record<string, string> = {
  senin: "Monday",
  selasa: "Tuesday",
  rabu: "Wednesday",
  kamis: "Thursday",
  jumat: "Friday",
  sabtu: "Saturday",
  minggu: "Sunday",
};

/**
 * The post's sections, as the site writes them in its structured
 * data.
 */
function readArticleSections(document: HTMLElement): string[] {
  const scripts = document.querySelectorAll("script[type='application/ld+json']");

  for (const script of scripts) {
    try {
      const parsed = JSON.parse(script.innerHTML);
      const nodes = parsed["@graph"] ?? [parsed];

      for (const node of nodes) {
        const section = node?.articleSection;

        if (Array.isArray(section) && section.length) {
          return section.map((s) => String(s).trim()).filter(Boolean);
        }

        if (typeof section === "string" && section.trim()) {
          return [section.trim()];
        }
      }
    } catch {
      // A block that is not JSON is skipped, like the site's own
      // scripts are.
    }
  }

  return [];
}

/**
 * The hoster a group of links belongs to.
 *
 * The name is the first short span in the group that is not the
 * group itself, and it is written in crimson in the movie layout.
 */
function readHosterName(group: HTMLElement): string {
  const named = group.querySelector("span.udj");
  if (named?.text?.trim()) return named.text.trim();

  const spans = [...group.querySelectorAll("span")];

  for (const span of spans) {
    const text = span.text.trim();

    // The name is short, and it is not a set of quality labels.
    if (!text || text.length > 24) continue;
    if (/\d{2,3}P/i.test(text)) continue;

    return text;
  }

  return "";
}

const anoboyParser = {
  /**
   * The listing of posts, as the home page and the category pages
   * show it.
   *
   * Every card is an anchor around a div, and the div holds the
   * poster, the title and the time it went up. The card carries the
   * link, so the id has to come from the anchor and not from the div.
   */
  parseList(document: HTMLElement): T.IAnoboyListItem[] {
    const anchors = document.querySelectorAll("a[href]");

    const list: T.IAnoboyListItem[] = [];
    const seen = new Set<string>();

    for (const anchor of anchors) {
      const href = anchor.getAttribute("href") || "";
      const animeId = buildPostId(href);

      if (!animeId || seen.has(animeId)) continue;

      const card = anchor.querySelector(".amv");
      if (!card) continue;

      const title =
        card.querySelector("h3")?.text?.trim() ||
        anchor.getAttribute("title")?.trim() ||
        "";

      if (!title) continue;

      seen.add(animeId);

      // The time it went up: "UP Minggu, 01:43 Wib".
      const jamup = card.querySelector(".jamup")?.text?.trim() || "";

      list.push({
        title,
        animeId,
        kind: postKind(title),
        poster: absoluteUrl(
          card.querySelector("img")?.getAttribute("data-src") ||
            card.querySelector("img")?.getAttribute("src")
        ),
        // The card carries a day and a time, not a date, so the date
        // has to come from the post itself.
        airedAt: parseAnoboyDate(null) || "",
        episodeNumber: parseEpisodeNumber(title),
        anoboyUrl: href,
      });
    }

    if (!list.length) {
      throw errorinCuy(404);
    }

    return list;
  },

  /**
   * The schedule: which series airs on which day.
   *
   * The table sits in a hidden div and is the site's own airing
   * chart: a title, the day it airs, and the hour.
   */
  parseSchedule(document: HTMLElement): T.IScheduleDay[] {
    const table = document.querySelector("#jadwal table") || document.querySelector("table");

    if (!table) {
      throw errorinCuy(404);
    }

    const rows = table.querySelectorAll("tr");

    const byDay = new Map<string, T.IScheduleItem[]>();

    for (const row of rows) {
      const cells = row.querySelectorAll("td");
      if (cells.length < 3) continue;

      const title = cells[0]?.text?.trim() || "";
      const day = cells[1]?.text?.trim() || "";
      const time = cells[2]?.text?.trim() || "";

      if (!title || !day) continue;

      const link = cells[0]?.querySelector("a")?.getAttribute("href") || "";
      const animeId = buildPostId(link);

      const englishDay = DAYS[day.toLowerCase()] || day;

      if (!byDay.has(englishDay)) {
        byDay.set(englishDay, []);
      }

      byDay.get(englishDay)!.push({
        title,
        animeId,
        time,
        anoboyUrl: link,
      });
    }

    if (!byDay.size) {
      throw errorinCuy(404);
    }

    return [...byDay.entries()].map(([day, animeList]) => ({ day, animeList }));
  },

  /**
   * The rows of the airing table, as the table has them.
   *
   * The schedule groups them by day, but what a catalogue needs is
   * the series itself, so the rows are read flat: a title, the day
   * it airs, the hour, and the link to its newest post.
   */
  parseScheduleRows(document: HTMLElement): {
    title: string;
    day: string;
    time: string;
    href: string;
  }[] {
    const table = document.querySelector("#jadwal table") || document.querySelector("table");

    if (!table) return [];

    const rows: { title: string; day: string; time: string; href: string }[] = [];

    for (const row of table.querySelectorAll("tr")) {
      const cells = row.querySelectorAll("td");
      if (cells.length < 3) continue;

      const title = cells[0]?.text?.trim() || "";
      const day = cells[1]?.text?.trim() || "";
      const time = cells[2]?.text?.trim() || "";

      if (!title || !day) continue;

      const href = cells[0]?.querySelector("a")?.getAttribute("href") || "";

      rows.push({ title, day, time, href });
    }

    return rows;
  },

  /**
   * The download list of a post.
   *
   * The page groups the links by hoster, and each group holds one
   * link per quality. A quality whose link is "none" is a
   * placeholder and is dropped rather than handed on as a link.
   */
  parseDownload(document: HTMLElement): T.IAnoboyFormat[] {
    // The site lays its download lists out two ways.
    //
    // An episode groups them in a span of its own, and names the
    // hoster in a span inside it. A movie puts each group in a plain
    // div and names the hoster in a crimson span inside that.
    //
    // Both are read the same way: a group is a container, the hoster
    // is the first short span in it, and the links are its anchors.
    const groups = [
      ...document.querySelectorAll("span.ud"),
      ...document.querySelectorAll("div[style*='margin-bottom']"),
    ];

    const qualityList: T.IAnoboyQuality[] = [];
    const seen = new Set<string>();

    for (const group of groups) {
      const title = readHosterName(group);
      if (!title || seen.has(title)) continue;

      const links = group
        .querySelectorAll("a")
        .map((link: HTMLElement) => ({
          title: link.text.trim(),
          url: link.getAttribute("href") || "",
        }))
        // A placeholder is written as "none", not as a link.
        .filter((link) => link.url && link.url !== "none" && link.url !== "#")
        // A link with no name is a leftover of the layout.
        .filter((link) => link.title);

      if (!links.length) continue;

      seen.add(title);
      qualityList.push({ title, qualityList: links });
    }

    return [{ title: "Download", qualityList }];
  },

  /**
   * A post: an episode or a movie.
   */
  parseDetails(document: HTMLElement, href: string): T.IAnoboyDetails {
    const rawTitle =
      document.querySelector("h1")?.text?.trim() ||
      document.querySelector("meta[property='og:title']")?.getAttribute("content") ||
      "";

    const title = rawTitle.replace(/Subtitle Indonesia/i, "").trim();

    const metaDate =
      document
        .querySelector("meta[property='article:published_time']")
        ?.getAttribute("content") || null;

    const poster = absoluteUrl(
      document.querySelector("meta[property='og:image']")?.getAttribute("content") ||
        document.querySelector(".thumb img")?.getAttribute("data-src") ||
        document.querySelector(".thumb img")?.getAttribute("src")
    );

    // The site's structured data holds the post's sections: for a
    // movie they are the genres, and for an episode they are the
    // series it belongs to.
    const sections = readArticleSections(document);

    const isMovie = postKind(title) === "movie";

    // "Anime-Movie" marks the kind of the post, not a genre.
    //
    // For a movie the sections are the genres. For an episode there
    // is one section, and it names the series the episode belongs to
    // - so it is not a genre, and it is kept apart.
    const genreList = isMovie
      ? sections.filter((section) => !/^anime[- ]?movie$/i.test(section))
      : [];

    const seriesName = isMovie ? "" : sections[0] || "";

    const synopsis: ISynopsis = {
      paragraphList: [...document.querySelectorAll(".entry-content p, .sinopsis p")]
        .map((el) => el.text.trim())
        .filter(Boolean),
    };

    // The navigation holds the previous and the next episode, which
    // is how the series is walked. The way back and the way forward
    // are icons, so the icon is what tells them apart - the text of
    // the link is the title of the neighbour.
    const navigation = document.querySelectorAll("#navigari a[href]");

    const neighbour = (icon: string) => {
      const el = [...navigation].find((a) => a.querySelector(`.${icon}`));
      const href = el?.getAttribute("href") || "";
      if (!href) return null;

      return {
        title: el?.getAttribute("title") || el?.text.trim() || "",
        animeId: buildPostId(href),
        anoboyUrl: href,
      };
    };

    const prevEpisode = neighbour("fa-fast-backward");
    const nextEpisode = neighbour("fa-fast-forward");

    return {
      title,
      animeId: buildPostId(href),
      kind: postKind(title),
      poster,
      synopsis,
      airedAt: parseAnoboyDate(metaDate) || "",
      episodeNumber: parseEpisodeNumber(title),
      genreList,
      seriesName,
      download: anoboyParser.parseDownload(document),
      prevEpisode,
      nextEpisode,
    };
  },
};

export default anoboyParser;
