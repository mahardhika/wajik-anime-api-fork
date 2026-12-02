/**
 * The western comics, read through the pages of the site itself.
 *
 * The site keeps a wall in front of its pages: a request that does
 * not carry the right cookie is met with a challenge page instead of
 * the comic. The cookie is short lived, so it is taken from the
 * environment and read fresh at every question.
 *
 * The requests do not go through the proxy: the cookie belongs to one
 * address, and the proxy leaves from another one.
 */

import readComicsOnlineConfig, {
  readComicsOnlineClearance,
  readComicsOnlineUserAgent,
} from "@configs/readcomicsonline.config.js";
import { parse, type HTMLElement } from "node-html-parser";
import type { IRcoChapter, IRcoComic, IRcoComicDetail } from "@interfaces/readcomicsonline.interface.js";

const { baseUrl } = readComicsOnlineConfig;

/** How many comics are asked for at a time. */
const PAGE_SIZE = 24;

const readComicsOnlineScraper = {
  /**
   * The headers that let a request in.
   *
   * The visitor and the cookie belong together: a cookie that is
   * offered by another visitor is not accepted.
   */
  headers(): Record<string, string> {
    const headers: Record<string, string> = {
      "User-Agent": readComicsOnlineUserAgent,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    };

    if (readComicsOnlineClearance) {
      headers.Cookie = `cf_clearance=${readComicsOnlineClearance}`;
    }

    return headers;
  },

  /**
   * A page of the site.
   *
   * When the wall answers with its challenge page instead of the
   * comic, the question is refused here rather than read as a page
   * without a comic in it.
   */
  async page(pathname: string): Promise<HTMLElement> {
    const url = new URL(pathname, baseUrl);
    const response = await fetch(url, { headers: this.headers(), redirect: "manual" });

    const html = await response.text();

    if (!response.ok || /Just a moment|challenge-platform|cf_chl/i.test(html.slice(0, 4000))) {
      throw new Error(
        `the wall of the site is in the way (${response.status}) - the cookie is to be refreshed`,
      );
    }

    return parse(html, { parseNoneClosedTags: true });
  },

  /**
   * The comics that carry a word.
   *
   * The site answers a word with the comics that carry it.
   */
  async search(query: string, limit = PAGE_SIZE): Promise<IRcoComic[]> {
    const term = String(query ?? "").trim();

    if (!term) return [];

    const document = await this.page(`advanced-search?name=${encodeURIComponent(term)}`);

    const cards = document.querySelectorAll('a[href*="/comic/"]');
    const comics: IRcoComic[] = [];
    const seen = new Set<string>();

    for (const card of cards) {
      const href = card.getAttribute("href") ?? "";
      const slug = href.split("/comic/")[1]?.split(/[/?#]/)[0] ?? "";

      // The listing of the chapters is on the page of the comic too;
      // only the card of the comic itself is wanted here.
      if (!slug || slug.includes("/") || seen.has(slug)) continue;

      const image = card.querySelector("img");
      const poster = image?.getAttribute("src") ?? "";
      const title = image?.getAttribute("alt")?.trim() || card.querySelector("p")?.text?.trim() || "";

      if (!title) continue;

      seen.add(slug);
      comics.push({ slug, title, poster, url: href });
    }

    return comics.slice(0, Math.max(1, limit));
  },

  /**
   * The comics that are read the most.
   *
   * The site has a list of its whole catalogue, and it can be put in
   * the order of how many readers a comic has. That order is what the
   * catalogue of this source begins from - the wanted ones, in the
   * order the site itself puts them in.
   *
   * The list holds sixty comics on a page, so a hundred of them are
   * two pages.
   */
  async popular(limit = 100): Promise<IRcoComic[]> {
    const comics: IRcoComic[] = [];
    const seen = new Set<string>();
    const perPage = 60;
    const wanted = Math.max(1, limit);

    for (let page = 1; comics.length < wanted && page <= 10; page += 1) {
      const document = await this.page(`comic-list?sort=views&page=${page}`);

      for (const card of document.querySelectorAll('a[href*="/comic/"]')) {
        const href = card.getAttribute("href") ?? "";
        const slug = href.split("/comic/")[1]?.split(/[/?#]/)[0] ?? "";

        if (!slug || slug.includes("/") || seen.has(slug)) continue;

        const title = card.text?.trim() ?? "";

        if (!title) continue;

        // The picture of the card stands next to the link, not in it.
        const parent = card.parentNode as HTMLElement | null;
        const box = (parent?.parentNode as HTMLElement | null) ?? parent;
        const poster = box?.querySelector("img")?.getAttribute("src") ?? "";

        seen.add(slug);
        comics.push({ slug, title, poster, url: href });

        if (comics.length >= wanted) break;
      }
    }

    return comics;
  },

  /** One comic, with its chapters. */
  async comic(slug: string): Promise<IRcoComicDetail> {
    const document = await this.page(`comic/${encodeURIComponent(slug)}`);

    const title = document.querySelector("h1")?.text?.trim() ?? slug;
    const poster =
      document.querySelector('img[src*="/cover/"]')?.getAttribute("src") ??
      document.querySelector("img.rc-cover, .rc-cover img")?.getAttribute("src") ??
      "";

    const status = document.querySelector("span.rounded-full")?.text?.trim() ?? "";

    const genres: string[] = [];
    for (const link of document.querySelectorAll('a[href*="/comic-list/category/"]')) {
      const name = link.text?.trim();
      if (name && !genres.includes(name)) genres.push(name);
    }

    const author = document.querySelector('a[href*="/comic-list/author/"]')?.text?.trim() ?? "";

    // The synopsis sits under the head that says so.
    let synopsis = "";
    for (const head of document.querySelectorAll("h3")) {
      if ((head.text ?? "").trim().toLowerCase() !== "synopsis") continue;
      const box = head.parentNode?.parentNode;
      synopsis = (box?.querySelector("p")?.text ?? "").trim();
      break;
    }

    const chapters: IRcoChapter[] = [];
    const seenChapters = new Set<string>();

    for (const link of document.querySelectorAll(`a[href*="/comic/${slug}/"]`)) {
      const href = link.getAttribute("href") ?? "";
      const id = href.split(`/comic/${slug}/`)[1]?.split(/[/?#]/)[0] ?? "";

      if (!id || seenChapters.has(id)) continue;

      const spans = link.querySelectorAll("span");
      const chapterTitle =
        spans[0]?.querySelector("span")?.text?.trim() || spans[0]?.text?.trim() || id;
      const date = spans[1]?.text?.trim() ?? "";

      seenChapters.add(id);
      chapters.push({ id, title: chapterTitle, date, url: href });
    }

    return { slug, title, poster, status, genres, author, synopsis, chapters };
  },

  /** The pictures of one chapter. */
  async chapter(slug: string, chapterId: string): Promise<string[]> {
    const document = await this.page(
      `comic/${encodeURIComponent(slug)}/${encodeURIComponent(chapterId)}`,
    );

    const pages: string[] = [];
    const seen = new Set<string>();

    for (const image of document.querySelectorAll("img")) {
      const src = image.getAttribute("src") ?? "";

      // The pictures of the chapter are the ones under /chapters/; the
      // poster of the comic is not one of them.
      if (!src.includes("/chapters/")) continue;
      if (seen.has(src)) continue;

      seen.add(src);
      pages.push(src);
    }

    return pages;
  },
};

export default readComicsOnlineScraper;
