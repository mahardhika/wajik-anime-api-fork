/**
 * DramaFren: the short chinese dramas, read through the pages of the
 * site and through one question of its own.
 *
 * The list of the dramas is a page of cards, and every card holds the
 * number of its drama, its name, its picture and how many episodes it
 * has. The episodes of a drama are asked for by name of the drama:
 * the answer is the whole list of episodes, and every episode carries
 * the address of its own video.
 *
 * The videos are files of the site - mp4s of a few qualities - so a
 * drama is watched and not read, and the address of the video is what
 * the player is given.
 */

import dramafrenConfig, {
  dramafrenAjax,
  dramafrenSite,
} from "@configs/dramafren.config.js";
import { parse, type HTMLElement } from "node-html-parser";
import type {
  IDramafrenDetail,
  IDramafrenDrama,
  IDramafrenEpisode,
} from "@interfaces/dramafren.interface.js";

const { baseUrl } = dramafrenConfig;

/** The headers of a browser - the site answers a browser. */
const HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

const dramafrenScraper = {
  /** A page of the site. */
  async page(pathname: string): Promise<HTMLElement> {
    const url = new URL(pathname, baseUrl);
    const response = await fetch(url, { headers: HEADERS });

    const html = await response.text();

    if (!response.ok || !html.trim()) {
      throw new Error(`the site answered ${response.status}`);
    }

    return parse(html, { parseNoneClosedTags: true });
  },

  /**
   * A page of the list of the dramas.
   *
   * The list is in pages of its own, and the number of the page is
   * what moves through it.
   */
  async catalog(page = 1): Promise<IDramafrenDrama[]> {
    const document = await this.page(`?msdb_catalog=1&msdb_page=${Math.max(1, page)}`);

    const dramas: IDramafrenDrama[] = [];
    const seen = new Set<string>();

    for (const card of document.querySelectorAll("article.msdb-card")) {
      const link = card.querySelector("a");
      const href = link?.getAttribute("href") ?? "";
      const book = href.match(/msdb_book=(\d+)/)?.[1] ?? "";

      if (!book || seen.has(book)) continue;

      const image = card.querySelector("img");
      const title = card.querySelector("h2")?.text?.trim() ?? image?.getAttribute("alt")?.trim() ?? "";

      if (!title) continue;

      const badge = card.querySelector(".msdb-badge")?.text?.trim() ?? "";
      const episodes = Number.parseInt(badge.match(/(\d+)/)?.[1] ?? "", 10) || null;

      // The line under the card holds the genres of the drama.
      const genres = (card.querySelector("p")?.text ?? "")
        .split("·")
        .map((genre) => genre.trim())
        .filter(Boolean);

      seen.add(book);
      dramas.push({
        book,
        title,
        poster: image?.getAttribute("src") ?? "",
        episodes,
        genres,
      });
    }

    return dramas;
  },

  /**
   * One drama, with its episodes.
   *
   * The list of the episodes comes from the site itself, and every
   * episode carries the address of its own video.
   */
  async drama(book: string): Promise<IDramafrenDetail> {
    const id = String(book ?? "").trim();

    if (!id) throw new Error("the drama has no number");

    const document = await this.page(`?msdb_book=${encodeURIComponent(id)}&msdb_lang=en`);

    const title =
      document.querySelector(".msdb-detail h1, .msdb-detail h2, h1")?.text?.trim() ??
      document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() ??
      "";

    const poster =
      document.querySelector(".msdb-detail-poster img")?.getAttribute("src") ??
      document.querySelector('meta[property="og:image"]')?.getAttribute("content") ??
      "";

    // The tags of the drama are its genres; the line above the name
    // is the publisher and the number of episodes, and not a genre.
    const genres: string[] = [];

    for (const tag of document.querySelectorAll(".msdb-tags span")) {
      const name = tag.text?.trim() ?? "";
      if (name && !genres.includes(name)) genres.push(name);
    }

    const synopsis =
      document.querySelector(".msdb-synopsis p, .msdb-synopsis")?.text?.trim() ?? "";

    const episodes = await this.playlist(id);

    return { book: id, title, poster, genres, synopsis, episodes };
  },

  /**
   * The episodes of a drama, with the address of the video of each.
   *
   * The question is asked of the site itself, and it answers with the
   * whole list: the episodes in order, and for every episode the
   * videos of its qualities.
   */
  async playlist(book: string): Promise<IDramafrenEpisode[]> {
    const body = new URLSearchParams({
      action: "msdb_playlist",
      book: String(book ?? "").trim(),
      lang: "en",
    });

    type PlaylistAnswer = {
      success?: boolean;
      data?: { episodes?: Array<{ id?: string; name?: string; sources?: Record<string, string> }> };
    };

    let answer: PlaylistAnswer | null = null;

    // The site says no when it is asked too often in a short time, so
    // the question is asked again - and the pause between the tries
    // grows, because the wall in front of the site is a wall that
    // counts.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (attempt > 0) {
        await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
      }

      try {
        const response = await fetch(dramafrenAjax, {
          method: "POST",
          headers: { ...HEADERS, "Content-Type": "application/x-www-form-urlencoded" },
          body,
        });

        answer = (await response.json()) as PlaylistAnswer;
      } catch {
        answer = null;
      }

      if (answer?.success) break;
    }

    if (!answer?.success) {
      throw new Error("the site did not give the episodes of the drama");
    }

    return (answer.data?.episodes ?? []).map((episode) => {
      const name = String(episode?.name ?? "").trim();
      const number = Number.parseInt(name.match(/(\d+)/)?.[1] ?? "", 10) || null;

      const sources: Record<string, string> = {};

      for (const [quality, url] of Object.entries(episode?.sources ?? {})) {
        if (typeof url === "string" && url.startsWith("https://")) sources[quality] = url;
      }

      return { id: String(episode?.id ?? ""), name, number, sources };
    });
  },

  /** The address of the drama on the site. */
  url(book: string): string {
    return `${dramafrenSite}/?msdb_book=${encodeURIComponent(book)}&msdb_lang=en`;
  },
};

export default dramafrenScraper;
