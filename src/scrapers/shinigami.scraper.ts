/**
 * shinigami: a reading site, read through its own api.
 *
 * The api is a plain rest api, so this source is json all the way:
 * the listing of the books, the book itself, the chapters of a book,
 * and the pages of a chapter.
 *
 * The api paginates by an offset, not by a page: "offset" says how
 * many books are skipped, so the pages of the listing are read by
 * moving the offset.
 */

import shinigamiConfig from "@configs/shinigami.config.js";
import { fetchJson } from "@helpers/fetchJson.js";
import { userAgent } from "@helpers/getHTML.js";
import type {
  IShinigamiChapter,
  IShinigamiEnvelope,
  IShinigamiManga,
  IShinigamiPages,
} from "@interfaces/shinigami.interface.js";

const { baseUrl } = shinigamiConfig;

/** How many books are asked for at a time. */
const PAGE_SIZE = 24;

const shinigamiScraper = {
  /**
   * One answer of the api.
   *
   * The api says in every answer whether it accepted the question: a
   * refusal comes back with a code of its own and a message, so an
   * answer that is not accepted is thrown rather than read as empty.
   */
  async ask<T>(path: string): Promise<T> {
    // The api root keeps a slash of its own, so the path is joined to
    // it and not to the host - otherwise "/v1" is lost.
    const url = new URL(path.replace(/^\//, ""), baseUrl);

    const answer = (await fetchJson(url, {
      headers: { "User-Agent": userAgent },
    })) as IShinigamiEnvelope<T>;

    if (answer?.retcode !== 0) {
      throw new Error(answer?.message ?? "the api did not accept the question");
    }

    return answer.data;
  },

  /**
   * A page of the listing of the books.
   *
   * The api skips the books that are already behind the offset, so the
   * page number is the offset divided by the size of a page.
   */
  async list(page: number): Promise<IShinigamiManga[]> {
    const offset = Math.max(0, (page - 1) * PAGE_SIZE);

    return (await this.ask<IShinigamiManga[]>(`/manga/list?limit=${PAGE_SIZE}&offset=${offset}`)) ?? [];
  },

  /**
   * The books that carry a word in their title.
   *
   * The api of the site answers a word with the books that carry it,
   * the closest one first.
   */
  async search(query: string, limit = 8): Promise<IShinigamiManga[]> {
    const term = String(query ?? "").trim();

    if (!term) return [];

    return (
      (await this.ask<IShinigamiManga[]>(
        `/manga/list?q=${encodeURIComponent(term)}&limit=${Math.max(1, Math.min(20, limit))}&offset=0`,
      )) ?? []
    );
  },

  /** One book. */
  async detail(mangaId: string): Promise<IShinigamiManga> {
    return this.ask<IShinigamiManga>(`/manga/detail/${encodeURIComponent(mangaId)}`);
  },

  /**
   * The chapters of a book, the newest first.
   *
   * The api can sort the chapters by their number, and a book of a
   * thousand chapters is read from its newest end - so the sort is
   * asked for, not left to the order of the answer.
   */
  async chapters(mangaId: string, limit: number): Promise<IShinigamiChapter[]> {
    const data = await this.ask<IShinigamiChapter[]>(
      `/chapter/${encodeURIComponent(mangaId)}/list?limit=${limit}&sort_by=chapter_number&sort_order=desc`,
    );

    return data ?? [];
  },

  /** The pages of one chapter. */
  async pages(chapterId: string): Promise<IShinigamiPages> {
    return this.ask<IShinigamiPages>(`/chapter/detail/${encodeURIComponent(chapterId)}`);
  },
};

export default shinigamiScraper;
