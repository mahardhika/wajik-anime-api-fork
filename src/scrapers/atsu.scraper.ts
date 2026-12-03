/**
 * atsu.moe: a reading site, read through its own api.
 *
 * The api is unversioned - "/api/manga/chapters" and not
 * "/api/v1/..." - and the versioned one asks for a token that is not
 * here, so the versioned one is left alone.
 *
 * The catalogue is a search engine, so the listing is a search with
 * an empty word: "*" means everything. The pictures live on a cdn of
 * the site's own, and the api only gives their path.
 */

import atsuConfig from "@configs/atsu.config.js";
import { fetchJson } from "@helpers/fetchJson.js";
import { userAgent } from "@helpers/getHTML.js";
import { fetchJsonWithCurl, isRefused, proxyAddress } from "@helpers/httpClient.js";
import type {
  IAtsuChapter,
  IAtsuChapters,
  IAtsuDocument,
  IAtsuMangaPage,
  IAtsuRead,
  IAtsuSearch,
} from "@interfaces/atsu.interface.js";

const { baseUrl } = atsuConfig;

/** How many books are asked for at a time. */
const PAGE_SIZE = 24;

/** How many chapters come in one page of the chapters of a book. */
const CHAPTERS_PER_PAGE = 50;

/**
 * How many pages of chapters are asked for at most.
 *
 * A book of a thousand chapters needs twenty pages of them - and a
 * book that answers the same page for ever is stopped here, so a
 * broken answer cannot hold the question for ever.
 */
const MAX_CHAPTER_PAGES = 60;

const atsuScraper = {
  /**
   * One answer of the api.
   *
   * The wall of the site looks at the fingerprint of the TLS
   * handshake: the one of node is asked for a challenge, and the one
   * of curl is let in. So when there is a proxy to go out through,
   * the question is asked with curl first - and when the proxy is
   * refused, the question is asked again without it, from the
   * address of this machine, which the site counts apart from the
   * address of the proxy.
   *
   * The own client is the last way out, so a source that answers it
   * keeps answering it.
   */
  async ask<T>(path: string, init: { method?: string; body?: string } = {}): Promise<T> {
    const url = new URL(path, baseUrl);

    const proxy = proxyAddress();

    if (proxy) {
      const headers: Record<string, string> = {
        "User-Agent": userAgent,
        Accept: "application/json",
        ...(init.body ? { "content-type": "application/json" } : {}),
      };

      const answer = await fetchJsonWithCurl(url, {
        method: init.method ?? "GET",
        headers,
        proxy,
        ...(init.body ? { body: init.body } : {}),
      });

      if (answer.ok) return answer.json as T;

      // The proxy was refused, or the question did not come back at
      // all - so it is asked once more from the address of this
      // machine.
      if (isRefused(answer.status) || answer.status === 0) {
        const direct = await fetchJsonWithCurl(url, {
          method: init.method ?? "GET",
          headers,
          proxy: null,
          ...(init.body ? { body: init.body } : {}),
        });

        if (direct.ok) return direct.json as T;
      }
    }

    return (await fetchJson(url, {
      method: init.method ?? "GET",
      headers: {
        "User-Agent": userAgent,
        ...(init.body ? { "content-type": "application/json" } : {}),
      },
      ...(init.body ? { body: init.body } : {}),
    })) as T;
  },

  /**
   * The books that carry a word in their title.
   *
   * The catalogue of the site is a search engine, so a title is asked
   * for by being searched for - and the site answers with the books
   * that carry the word, the closest one first.
   */
  async search(query: string, perPage = 8): Promise<IAtsuDocument[]> {
    const params = new URLSearchParams({
      q: String(query ?? "").trim(),
      query_by: "title,englishTitle,otherNames",
      include_fields:
        "id,title,englishTitle,authors,poster,posterSmall,posterMedium,type,medium,isAdult,status,year,mbRating,popularity,dateAdded",
      filter_by: "hidden:!=true",
      page: "1",
      per_page: String(Math.max(1, Math.min(20, perPage))),
    });

    const answer = await this.ask<IAtsuSearch>(`/collections/manga/documents/search?${params}`);

    return (answer?.hits ?? []).map((hit) => hit.document).filter(Boolean);
  },

  /**
   * The books that carry these titles, asked for in one question.
   *
   * The catalogue of the site is a search engine, and a search engine
   * can be asked about many words at once - so three hundred titles
   * are one question instead of three hundred. That matters: the site
   * puts a wall in front of itself when there are many questions.
   *
   * The answer is a list of lists: the books of every title, in the
   * order the titles were asked for.
   */
  async searchMany(titles: string[], perPage = 5): Promise<IAtsuDocument[][]> {
    const wanted = (titles ?? [])
      .map((title) => String(title ?? "").trim())
      .filter(Boolean)
      .slice(0, 300);

    if (!wanted.length) return [];

    const queries = wanted.map((title) => ({
      collection: "manga",
      q: title,
      query_by: "title,englishTitle,otherNames",
      per_page: Math.max(1, Math.min(20, perPage)),
      filter_by: "hidden:!=true",
    }));

    for (const path of [
      "/collections/manga/documents/multi_search",
      "/multi_search",
    ]) {
      try {
        const answer = await this.ask<{ results?: Array<{ hits?: Array<{ document?: IAtsuDocument }> }> }>(
          path,
          { method: "POST", body: JSON.stringify({ queries }) },
        );

        const results = answer?.results;

        if (Array.isArray(results) && results.length === wanted.length) {
          return results.map((result) =>
            (result?.hits ?? [])
              .map((hit) => hit?.document)
              .filter((document): document is IAtsuDocument => Boolean(document)),
          );
        }
      } catch {
        // Try the next door.
      }
    }

    // The engine would not take the questions in one - so they are
    // asked one by one.
    const out: IAtsuDocument[][] = [];

    for (const title of wanted) {
      out.push(await this.search(title, perPage));
    }

    return out;
  },

  /**
   * One book, read from the page of the site itself.
   *
   * The site knows a book by a short string, and its own page of that
   * book carries the summary, the genres and the chapters of it - so
   * the book is asked for by its id, and not looked for in the
   * catalogue (where it may sit on any page).
   */
  async page(mangaId: string): Promise<IAtsuMangaPage | null> {
    const answer = await this.ask<{ mangaPage?: IAtsuMangaPage } | IAtsuMangaPage>(
      `/api/manga/page?id=${encodeURIComponent(mangaId)}`,
    );

    // The site puts the book of the page inside a wrapper of its own,
    // so the wrapper is opened before the book is read.
    const page =
      (answer as { mangaPage?: IAtsuMangaPage })?.mangaPage ?? (answer as IAtsuMangaPage | null);

    return page?.id ? page : null;
  },

  /**
   * A page of the catalogue.
   *
   * The search engine needs a word, and "*" is the word that means
   * everything - so the listing of the catalogue is a search with that
   * word, and the page number is the one of the search.
   */
  async list(page: number): Promise<IAtsuDocument[]> {
    const params = new URLSearchParams({
      q: "*",
      query_by: "title,englishTitle,otherNames,authors,acronyms",
      include_fields:
        "id,title,englishTitle,authors,poster,posterSmall,posterMedium,type,medium,isAdult,status,year,mbRating,popularity,dateAdded",
      filter_by: "hidden:!=true",
      page: String(Math.max(1, page)),
      per_page: String(PAGE_SIZE),
    });

    const answer = await this.ask<IAtsuSearch>(`/collections/manga/documents/search?${params}`);

    return (answer?.hits ?? []).map((hit) => hit.document).filter(Boolean);
  },

  /**
   * A page of the chapters of a book.
   *
   * The pages of that door of the api are counted from zero - the
   * page numbered one already skips the fifty newest chapters of the
   * book - so zero is a page like any other.
   */
  async chapters(mangaId: string, page: number): Promise<IAtsuChapters> {
    const params = new URLSearchParams({
      id: mangaId,
      filter: "all",
      sort: "desc",
      page: String(Math.max(0, page)),
    });

    return this.ask<IAtsuChapters>(`/api/manga/chapters?${params}`);
  },

  /**
   * Every chapter of a book.
   *
   * The page of the site carries only the newest and the oldest
   * chapters of a book - the ones in between are left out of it - so
   * the chapters are asked for from the paged door of the api, which
   * hands them out fifty at a time.
   *
   * The walk starts at the page zero - the page one already skips the
   * fifty newest chapters of the book - and it goes on until a page
   * comes back with fewer chapters than a full one, which is the last
   * page of the book.
   *
   * The same chapter can be in two pages, and two groups of
   * translators can put up a chapter with the same number - so the
   * chapters already seen are left out by their id.
   */
  async allChapters(mangaId: string): Promise<IAtsuChapter[]> {
    // The site has a door of its own that carries every chapter of a
    // book in one answer - and one question is one question, and the
    // site counts them. So that door is asked first, and the walk over
    // the pages is only the way out when it stays shut.
    const whole = await this.allChaptersAtOnce(mangaId);

    if (whole.length) return whole;

    const out: IAtsuChapter[] = [];
    const seen = new Set<string>();

    for (let page = 0; page < MAX_CHAPTER_PAGES; page += 1) {
      let answer: IAtsuChapters | null = null;

      try {
        answer = await this.chapters(mangaId, page);
      } catch (error) {
        // A page that does not come back ends the walk - what came
        // back before it is what there is.
        if (!out.length) throw error;

        break;
      }

      const chapters = answer?.chapters ?? [];

      for (const chapter of chapters) {
        if (!chapter?.id || seen.has(chapter.id)) continue;

        seen.add(chapter.id);
        out.push(chapter);
      }

      // A page that is not full is the last page of the book.
      if (chapters.length < CHAPTERS_PER_PAGE) break;
    }

    return out;
  },

  /**
   * Every chapter of a book, in one answer.
   *
   * The site has a door for it - and when it is open, the whole list
   * comes in one question instead of one question per page of fifty.
   *
   * @param {string} mangaId
   * @returns {Promise<IAtsuChapter[]>}
   */
  async allChaptersAtOnce(mangaId: string): Promise<IAtsuChapter[]> {
    const params = new URLSearchParams({ mangaId });

    try {
      const answer = await this.ask<IAtsuChapters>(
        `/api/manga/allChapters?${params}`,
      );

      const chapters = answer?.chapters ?? [];

      return chapters.filter((chapter) => Boolean(chapter?.id));
    } catch {
      // The door is shut - the pages are walked instead.
      return [];
    }
  },

  /** The pages of one chapter. */
  async pages(mangaId: string, chapterId: string): Promise<IAtsuRead> {
    const params = new URLSearchParams({
      mangaId,
      chapterId,
    });

    return this.ask<IAtsuRead>(`/api/read/chapter?${params}`);
  },
};

export default atsuScraper;
