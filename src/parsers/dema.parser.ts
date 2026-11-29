import * as T from "@interfaces/dema.interface.js";
import type { HTMLElement } from "node-html-parser";
import errorinCuy from "@helpers/errorinCuy.js";
import demaConfig from "@configs/dema.config.js";

const { baseUrl } = demaConfig;

/**
 * An address the web can load.
 *
 * The site writes its pictures as a path ("/uploads/2026.jpg"), and a
 * path alone is not an address: the reader's browser would ask their
 * own server for it, and get nothing. So a path is joined to the site
 * it belongs to.
 */
export function absoluteUrl(src: string | null | undefined): string | null {
  const value = (src ?? "").trim();

  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;

  return `${baseUrl}${value.startsWith("/") ? "" : "/"}${value}`;
}

/**
 * The slug of a watch page.
 *
 * The site addresses a page by its slug, in the "watch" query:
 * "index.php?watch=eps-937-sub".
 */
/**
 * The picture that stays.
 *
 * The site shows a preview of the video next to every card, and that
 * preview lives at an address with a short life in it - it is gone in
 * half a minute, so it is never the picture of a title. The stills
 * the site keeps, and the ones of the film database, are the ones
 * that last.
 *
 * @param element the element that holds the picture
 * @returns the address of the picture, or null
 */
export function parsePoster(element: HTMLElement | null | undefined): string | null {
  const images = [...(element?.querySelectorAll("img") ?? [])];

  for (const image of images) {
    const src = absoluteUrl(image.getAttribute("src") ?? image.getAttribute("data-src"));
    if (!src) continue;
    if (src.includes("iv.okcdn.ru/videoPreview")) continue;
    if (/logo|placeholder|default/i.test(src)) continue;
    return src;
  }

  return null;
}

export function parseWatchSlug(href: string | null | undefined): string {
  const match = (href ?? "").match(/[?&]watch=([^&#]+)/);

  if (!match?.[1]) return "";

  return decodeURIComponent(match[1]);
}

/**
 * The address of a watch page.
 */
export function watchUrl(slug: string): string {
  return `${baseUrl}/?watch=${encodeURIComponent(slug)}`;
}

/**
 * The address of a franchise.
 */
export function franchiseUrl(name: string): string {
  return `${baseUrl}/?${new URLSearchParams({ franchise: name }).toString()}`;
}

/**
 * The number of an episode.
 *
 * The site writes it in two ways: "Eps 937." on a card of a listing,
 * and "Episode 937" on the page of the episode.
 */
export function parseEpisodeNumber(text: string | null | undefined): string {
  const match = (text ?? "").match(/(\d{1,4})/);

  return match?.[1] ?? "";
}

/**
 * The name of a franchise, without the mark the site puts in front of
 * it: the page writes "Doraemon" with a little picture in front of
 * the name, and the name is what the site filters by.
 */
export function parseFranchiseName(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/[^\p{L}\p{N} .&'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The date a page was uploaded.
 *
 * The site writes it in its own structured data, and nowhere else - the
 * listings carry no date at all.
 */
export function parseUploadDate(document: HTMLElement): string | null {
  const scripts = document.querySelectorAll("script[type='application/ld+json']");

  for (const script of scripts) {
    try {
      const parsed = JSON.parse(script.innerHTML);
      const stamp = Date.parse(String(parsed?.uploadDate ?? ""));

      if (Number.isFinite(stamp)) return new Date(stamp).toISOString();
    } catch {
      // A block that is not json is skipped, like the site's own
      // scripts are.
    }
  }

  return null;
}

/**
 * The cards of a listing.
 *
 * The catalogue is a grid of cards, and a card carries the link, the
 * picture, the title and the mark of the franchise the item belongs
 * to. The carousel above the grid holds the films of the site and
 * carries no such mark, so a card without the mark is not a card of
 * the catalogue.
 */
export function parseCards(document: HTMLElement, category: string = ""): T.IDemaCard[] {
  const anchors = document.querySelectorAll("a[href*='watch=']");
  const cards: T.IDemaCard[] = [];
  const seen = new Set<string>();

  for (const anchor of anchors) {
    const slug = parseWatchSlug(anchor.getAttribute("href"));

    if (!slug || seen.has(slug)) continue;

    const franchise = anchor.querySelector("span[title='Seri Anime']");
    const number = anchor.querySelector("span[title='Nomor Episode']");
    const kind = anchor.querySelector("span[title='Kategori Tayangan']");

    // The carousel of the films carries no mark of the franchise, so
    // it is not part of the catalogue.
    if (!franchise && !number) continue;

    seen.add(slug);

    const badge = number?.text.trim() ?? "";
    const heading = anchor.querySelector("h3");
    const title =
      (heading?.text ?? "").replace(badge, "").trim() ||
      (anchor.getAttribute("aria-label") ?? "").replace(/^Tonton\s+/i, "").trim();

    cards.push({
      title,
      slug,
      franchise: parseFranchiseName(franchise?.text),
      category: kind?.text.trim() || category,
      episodeNumber: parseEpisodeNumber(badge),
      poster: parsePoster(anchor),
      synopsis: anchor.querySelector("p")?.text.trim() || null,
      url: watchUrl(slug),
    });
  }

  return cards;
}

/**
 * The franchises a listing holds.
 *
 * Every card of the catalogue carries the mark of its franchise, so
 * the marks of a listing are the franchises the site knows.
 */
export function parseFranchises(document: HTMLElement): string[] {
  const names = new Set<string>();

  for (const card of parseCards(document)) {
    if (card.franchise) names.add(card.franchise);
  }

  return [...names];
}

/**
 * How many pages a listing has.
 *
 * The site numbers its pages in the links under the grid, and the
 * last of them is the last page.
 */
export function parseTotalPages(document: HTMLElement): number {
  let totalPages = 1;

  for (const anchor of document.querySelectorAll("a[href]")) {
    const match = (anchor.getAttribute("href") ?? "").match(/[?&]p=(\d+)/);

    if (match?.[1]) totalPages = Math.max(totalPages, Number(match[1]));
  }

  return totalPages;
}

/**
 * The name of the server the links come from.
 *
 * The panel of the links names it at its head: "Server Standar".
 */
function readServerName(document: HTMLElement): string {
  for (const heading of document.querySelectorAll("h3")) {
    if (!/link unduhan/i.test(heading.text)) continue;

    const name = heading.parentNode?.querySelector("span")?.text.trim();

    if (name) return name;
  }

  return "Download";
}

/**
 * The download links of a page, by quality.
 *
 * The page holds one row per quality, and the row carries the label
 * of the quality in a span and the link in an anchor. A quality that
 * is not there has no link at all - it says "KOSONG" and asks for a
 * login - so it is not a link and is left out.
 */
export function parseDownload(document: HTMLElement): T.IDemaDownload[] {
  const server = readServerName(document);
  const qualityList: T.IDemaDownloadQuality[] = [];
  const seen = new Set<string>();

  for (const anchor of document.querySelectorAll("a[href*='download.php']")) {
    const href = anchor.getAttribute("href");

    if (!href) continue;

    const labels = (anchor.parentNode?.querySelectorAll("span") ?? []).map((span) =>
      span.text.trim()
    );

    const label = labels.find((text) => /\d{3,4}\s*p/i.test(text)) ?? "";
    const note = labels.find((text) => text && !/\d{3,4}\s*p/i.test(text)) ?? "";
    const title = label || "Download";

    if (seen.has(title)) continue;

    seen.add(title);

    qualityList.push({
      title,
      size: null,
      note: note || null,
      urlList: [{ title: server, url: absoluteUrl(href) ?? "" }],
    });
  }

  return [{ title: "Download", qualityList }];
}

/**
 * The episode before and the episode after.
 *
 * The page names the two of them, so the name is what tells them
 * apart.
 */
export function parseNeighbours(document: HTMLElement): {
  prevEpisode: T.IDemaNeighbour | null;
  nextEpisode: T.IDemaNeighbour | null;
} {
  let prevEpisode: T.IDemaNeighbour | null = null;
  let nextEpisode: T.IDemaNeighbour | null = null;

  for (const anchor of document.querySelectorAll("a[href*='watch=']")) {
    const text = anchor.text;
    const isPrevious = /episode sebelumnya/i.test(text);
    const isNext = /episode berikutnya/i.test(text);

    if (!isPrevious && !isNext) continue;

    const slug = parseWatchSlug(anchor.getAttribute("href"));

    if (!slug) continue;

    const paragraphs = anchor.querySelectorAll("p");
    const title = paragraphs[paragraphs.length - 1]?.text.trim() ?? "";

    const neighbour: T.IDemaNeighbour = { title, slug, url: watchUrl(slug) };

    if (isPrevious) prevEpisode = neighbour;
    else nextEpisode = neighbour;
  }

  return { prevEpisode, nextEpisode };
}

/**
 * The episodes of the franchise, as the page of an episode lists them.
 *
 * The page holds a panel of the episodes of the franchise, and every
 * one of them carries its number and its title.
 */
export function parsePlaylist(document: HTMLElement): T.IDemaEpisode[] {
  const panel = document.querySelector("#sidebarTabPlaylist") ?? document;
  const list: T.IDemaEpisode[] = [];
  const seen = new Set<string>();

  for (const anchor of panel.querySelectorAll("a[href*='watch=']")) {
    const slug = parseWatchSlug(anchor.getAttribute("href"));

    if (!slug || seen.has(slug)) continue;

    seen.add(slug);

    const badge = anchor.querySelector("span")?.text.trim() ?? "";
    const number = badge.match(/(\d{1,4})/);

    list.push({
      episodeNumber: number?.[1] ?? "",
      title: anchor.querySelector("h4")?.text.trim() ?? "",
      slug,
      poster: parsePoster(anchor),
      // The page carries no date of its episodes.
      airedAt: null,
      category: number ? "" : badge,
      url: watchUrl(slug),
    });
  }

  return list;
}

/**
 * The marks of a watch page.
 *
 * The page holds the franchise, the category, the audio and the number
 * of the episode in one row of marks above the title.
 */
function readBadges(heading: HTMLElement | null | undefined): {
  franchise: string;
  category: string;
  audio: string;
  episodeNumber: string;
} {
  const block = heading?.parentNode;

  // The mark of the franchise is a link, and its row holds the other
  // marks too.
  const link = block?.querySelector("a[href*='franchise=']");
  const row = link?.parentNode ?? block;

  let category = "";
  let audio = "";
  let episodeNumber = "";

  for (const span of row?.querySelectorAll("span") ?? []) {
    // The mark of the audio and the mark of the number carry an
    // emoji in front of them.
    const text = span.text.replace(/^[^\p{L}\p{N}]+/u, "").trim();

    if (/^TV Series$/i.test(text)) category = text;
    else if (/^Movie/i.test(text)) category = "Movie";
    else if (/^Special$/i.test(text)) category = text;
    else if (/^Episode\s*\d{1,4}/i.test(text)) episodeNumber = parseEpisodeNumber(text);
    else if (/(DUB|SUB)\s*INDO/i.test(text)) audio = text;
  }

  return {
    franchise: parseFranchiseName(link?.text),
    category,
    audio,
    episodeNumber,
  };
}

/**
 * A watch page: an episode or a film.
 */
/**
 * The player of the page.
 *
 * The page carries the video in an iframe (ok.ru), so the address of
 * that iframe is the address that plays. It is kept here so the
 * catalogue can play the episode in the page, without a tab.
 */
export function parseStreamingUrl(document: HTMLElement): string | null {
  const frame = document.querySelector(
    "#mainVideoIframe, iframe[src*='ok.ru'], iframe[src*='videoembed']",
  );
  const raw = frame?.getAttribute("data-src") ?? frame?.getAttribute("src") ?? null;

  return absoluteUrl(raw);
}

export function parseDetails(document: HTMLElement, slug: string): T.IDemaDetails {
  const heading = document.querySelector("h1");

  const title =
    heading?.text.trim() ||
    document.querySelector("meta[property='og:title']")?.getAttribute("content")?.trim() ||
    "";

  const poster = absoluteUrl(
    document.querySelector("meta[property='og:image']")?.getAttribute("content")
  );

  const synopsis: ISynopsis = {
    paragraphList: [...document.querySelectorAll("#synopsisBox p")]
      .map((el) => el.text.trim())
      .filter(Boolean),
  };

  const badges = readBadges(heading);
  const airedAt = parseUploadDate(document) ?? "";
  const { prevEpisode, nextEpisode } = parseNeighbours(document);

  return {
    title,
    slug,
    kind: badges.category === "Movie" ? "movie" : "series",
    category: badges.category,
    franchise: badges.franchise,
    poster,
    synopsis,
    airedAt,
    aired_at: airedAt,
    episodeNumber: badges.episodeNumber,
    // The site names no genre.
    genre: [],
    audio: badges.audio,
    streamingUrl: parseStreamingUrl(document),
    download: parseDownload(document),
    episodeList: parsePlaylist(document),
    prevEpisode,
    nextEpisode,
    url: watchUrl(slug),
  };
}

const demaParser = {
  absoluteUrl,
  watchUrl,
  franchiseUrl,
  parseCards,
  parseFranchises,
  parseTotalPages,
  parseDownload,
  parseNeighbours,
  parsePlaylist,
  parseStreamingUrl,
  parseDetails,
};

export default demaParser;
