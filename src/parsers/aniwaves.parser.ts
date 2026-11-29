import * as T from "@interfaces/aniwaves.interface.js";
import type { HTMLElement } from "node-html-parser";
import errorinCuy from "@helpers/errorinCuy.js";
import aniwavesConfig from "@configs/aniwaves.config.js";

const { baseUrl } = aniwavesConfig;

/**
 * The months, in English, as the site writes them.
 */
const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/**
 * The kinds of title the site writes.
 */
const TYPES = /^(tv|movie|ona|special|ova|tv special|tv short|documentary)$/i;

/**
 * A date in any of the shapes the site writes it.
 *
 *   "2026-10-04T00:00:00+09:00" -> the air date of an episode
 *   "2026/10/03 15:00"          -> the release stamp of an episode
 *   "Oct 4, 2026 to ?"          -> the dates a series aired
 */
export function parseAniwavesDate(raw: string | null | undefined): string | null {
  if (!raw) return null;

  const text = raw.trim();

  if (!text) return null;

  // The air date of an episode: an iso stamp with a zone on it.
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (iso) {
    const stamp = Date.parse(text);

    if (Number.isFinite(stamp)) return new Date(stamp).toISOString();
  }

  // The release stamp of an episode: a year, a month and a day.
  const slash = text.match(/^(\d{4})\/(\d{2})\/(\d{2})/);

  if (slash) {
    const stamp = Date.UTC(Number(slash[1]), Number(slash[2]) - 1, Number(slash[3]));

    if (Number.isFinite(stamp)) return new Date(stamp).toISOString();
  }

  // The dates a series aired: "Oct 4, 2026 to ?".
  const named = text.match(/([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s*(\d{4})?/);

  if (named) {
    const month = MONTHS[(named[1] ?? "").slice(0, 3).toLowerCase()];
    const day = Number(named[2]);
    const year = Number(named[3]) || new Date().getFullYear();

    if (month && day) {
      const stamp = Date.UTC(year, month - 1, day);

      return new Date(stamp).toISOString();
    }
  }

  const stamp = Date.parse(text);

  return Number.isFinite(stamp) ? new Date(stamp).toISOString() : null;
}

/**
 * An address the web can load.
 *
 * The site writes its pictures as an address already, but a path is
 * not an address, so a path is joined to the site it belongs to.
 */
export function absoluteUrl(src: string | null | undefined): string | null {
  const value = (src ?? "").trim();

  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;

  return `${baseUrl}${value.startsWith("/") ? "" : "/"}${value}`;
}

/**
 * A number of episodes, when the site writes one.
 *
 * The site writes "8 / ?" when it does not know how many episodes a
 * title has, and "12 / 12" when it does - so the first number is the
 * one that counts.
 */
function readCount(raw: string | null | undefined): number | null {
  const text = (raw ?? "").trim();

  if (!text || text === "?") return null;

  const count = Number(text.split("/")[0]?.trim());

  return Number.isFinite(count) ? count : null;
}

/**
 * The kind of a title, as the site writes it.
 *
 * The grid of the site puts it in a corner of the card, and the
 * smaller cards of the home page put it in a dot of the line of
 * numbers. A dot holds other things too, so only a dot that holds a
 * kind of title is read.
 */
function readType(card: HTMLElement): string {
  const right = card.querySelector(".right")?.text?.trim();

  if (right) return right;

  for (const dot of card.querySelectorAll(".dot")) {
    const text = dot.text.trim();

    if (TYPES.test(text)) return text;
  }

  return "";
}

/**
 * The lines of the table of facts of a title.
 *
 * The page of a title holds a table of "Type: TV", "Episodes: 8 / ?"
 * and the like, and the rows are read as pairs: the word before the
 * colon is the name, the rest is the answer.
 */
function readMeta(document: HTMLElement): Record<string, string> {
  const meta: Record<string, string> = {};

  for (const row of document.querySelectorAll("#w-info .bmeta .meta div")) {
    const text = row.text.replace(/\s+/g, " ").trim();
    const match = text.match(/^([A-Za-z][A-Za-z ]*?):\s*(.*)$/);

    if (!match) continue;

    const key = (match[1] ?? "").trim().toLowerCase();
    const value = (match[2] ?? "").trim();

    if (key && value && !(key in meta)) meta[key] = value;
  }

  return meta;
}

/**
 * The genres of a title.
 *
 * The genres are links in their own row, so they are read as links
 * and not as the text of the row - the text would be one long line.
 */
function readGenres(document: HTMLElement): string[] {
  for (const row of document.querySelectorAll("#w-info .bmeta .meta div")) {
    const text = row.text.replace(/\s+/g, " ").trim();

    if (!/^genres:/i.test(text)) continue;

    return row
      .querySelectorAll("a")
      .map((link: HTMLElement) => link.text.trim())
      .filter(Boolean);
  }

  return [];
}

/**
 * The media of an episode, as the catalogue holds it.
 *
 * The site groups the servers by the kind of their language, and
 * each server is one link - so the groups are the groups of the
 * catalogue, and the servers are the links in them.
 */
function buildDownload(serverList: T.IAniwavesServer[]): T.IAniwavesFormat[] {
  const byType = new Map<string, T.IAniwavesQuality>();

  for (const server of serverList) {
    if (!server.url) continue;

    const key = server.type || "other";

    if (!byType.has(key)) {
      byType.set(key, { title: key.toUpperCase(), qualityList: [] });
    }

    byType.get(key)!.qualityList.push({ title: server.title, url: server.url });
  }

  if (!byType.size) return [];

  return [{ title: "Download", qualityList: [...byType.values()] }];
}

const aniwavesParser = {
  /**
   * The titles of a listing.
   *
   * The site lays its cards out in two ways: the big cards of a grid
   * and the small cards of a table. Both are read the same way - the
   * number of the title is on the poster, the name of the title is
   * in the card, and the counts are in the card as well.
   */
  parseCards(document: HTMLElement): T.IAniwavesCard[] {
    const list: T.IAniwavesCard[] = [];
    const seen = new Set<string>();

    for (const poster of document.querySelectorAll("[data-tip]")) {
      const animeId = (poster.getAttribute("data-tip") ?? "").trim();

      if (!/^\d+$/.test(animeId) || seen.has(animeId)) continue;

      // The number is on the poster, and a poster holds a picture.
      const image = poster.querySelector("img");

      if (!image) continue;

      const card = poster.closest(".item") ?? poster;

      const title =
        card.querySelector("a.name.d-title")?.text?.trim() ||
        card.querySelector(".name.d-title")?.text?.trim() ||
        image.getAttribute("alt")?.trim() ||
        "";

      if (!title) continue;

      seen.add(animeId);

      list.push({
        title,
        animeId,
        poster: absoluteUrl(image.getAttribute("src")),
        type: readType(card),
        subEpisodeCount: readCount(
          card.querySelector(".ep-status.sub span")?.text?.trim(),
        ),
        dubEpisodeCount: readCount(
          card.querySelector(".ep-status.dub span")?.text?.trim(),
        ),
        totalEpisodeCount: readCount(
          card.querySelector(".ep-status.total span")?.text?.trim(),
        ),
        genreList: card
          .querySelectorAll(".genre a")
          .map((link: HTMLElement) => link.text.trim())
          .filter(Boolean),
        href:
          card.querySelector("a[href*='/watch/']")?.getAttribute("href")?.trim() || "",
      });
    }

    if (!list.length) {
      throw errorinCuy(404);
    }

    return list;
  },

  /**
   * The episodes of a title.
   *
   * The list is a piece of html that the site hands out on its own,
   * and every episode is an anchor that carries its number, the date
   * it aired and the name it has.
   */
  parseEpisodes(document: HTMLElement | null): T.IAniwavesEpisode[] {
    if (!document) return [];

    const list: T.IAniwavesEpisode[] = [];

    for (const item of document.querySelectorAll("li")) {
      const anchor = item.querySelector("a[data-num]");

      if (!anchor) continue;

      const episodeNumber = (anchor.getAttribute("data-num") ?? "").trim();

      if (!episodeNumber) continue;

      const name = item.querySelector(".d-title")?.text?.trim() || "";

      list.push({
        episodeNumber,
        title: name || `Episode ${episodeNumber}`,
        airedAt: parseAniwavesDate(anchor.getAttribute("data-aired")),
        slug: (anchor.getAttribute("data-slug") ?? "").trim(),
        path: (anchor.getAttribute("href") ?? "").trim(),
        duration: Number(anchor.getAttribute("data-duration")) || null,
        sub: anchor.getAttribute("data-sub") === "1",
        dub: anchor.getAttribute("data-dub") === "1",
      });
    }

    return list;
  },

  /**
   * The servers of one episode.
   *
   * The list is a piece of html as well, and the servers are grouped
   * by the kind of their language. Each server holds a token, not an
   * address: the address is asked for with another call.
   */
  parseServers(document: HTMLElement | null): T.IAniwavesServer[] {
    if (!document) return [];

    const list: T.IAniwavesServer[] = [];

    for (const group of document.querySelectorAll(".type")) {
      const type = (group.getAttribute("data-type") ?? "").trim();

      for (const item of group.querySelectorAll("li")) {
        const linkId = (item.getAttribute("data-link-id") ?? "").trim();
        const title = item.text.trim();

        if (!linkId || !title) continue;

        list.push({ title, type, linkId, url: null });
      }
    }

    return list;
  },

  /**
   * One title, with everything the page of it holds.
   *
   * The page of a title holds its name, its picture, its kind, its
   * genres, its story and the dates it aired - but not its episodes
   * and not the servers of an episode, so both are handed in.
   */
  parseDetails(
    document: HTMLElement,
    animeId: string,
    episodeList: T.IAniwavesEpisode[],
    serverList: T.IAniwavesServer[],
    episode: T.IAniwavesEpisode | null,
  ): T.IAniwavesDetails {
    // The site answers a title it does not know with a page that
    // holds no title at all, so the page is checked before it is
    // read - otherwise a title that is not there would be answered
    // with an empty one.
    if (!document.querySelector("#w-info")) {
      errorinCuy(404);
    }

    const meta = readMeta(document);

    const title =
      document.querySelector("#w-info h1.title")?.text?.trim() ||
      document.querySelector("#w-info h1")?.text?.trim() ||
      document.querySelector("meta[property='og:title']")?.getAttribute("content")?.trim() ||
      "";

    const poster =
      document.querySelector("#w-info .poster img")?.getAttribute("src") ||
      document.querySelector("meta[property='og:image']")?.getAttribute("content") ||
      null;

    const story =
      document.querySelector("#w-info .synopsis .text.content")?.text?.trim() ||
      document.querySelector("#w-info .synopsis")?.text?.trim() ||
      "";

    const sourceUrl =
      document.querySelector("link[rel='canonical']")?.getAttribute("href")?.trim() || "";

    // The page says how many episodes there are, but the list of the
    // episodes is the truth, so the list wins.
    const episodeCount = episodeList.length || readCount(meta["episodes"]) || 0;

    return {
      title,
      animeId,
      poster: absoluteUrl(poster),
      type: meta["type"] ?? "",
      status: meta["status"] ?? "",
      genre: readGenres(document),
      synopsis: { paragraphList: story ? [story] : [] },
      airedAt: episode?.airedAt ?? parseAniwavesDate(meta["date aired"]) ?? "",
      premieredAt: parseAniwavesDate(meta["date aired"]) ?? "",
      episodeNumber: episode?.episodeNumber ?? "",
      episodeTitle: episode?.title ?? "",
      episodeCount,
      episodeList,
      download: buildDownload(serverList),
      serverList,
      streamingUrl: serverList.find((server) => server.url)?.url ?? null,
      sourceUrl,
    };
  },
};

export default aniwavesParser;
