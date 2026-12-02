/**
 * The catalogue's shape of what the site of the western comics hands
 * out.
 *
 * The site speaks in its own words - a slug, a chapter that is called
 * "Annual 5", a genre that is the name of a publisher - and the
 * catalogue speaks in the words of every other source. This is the
 * place where the two meet.
 *
 * The pictures are not copied: the site names them on its cdn, and
 * the browser of the reader fetches them from there.
 */

import type { IRcoChapter, IRcoComic, IRcoComicDetail } from "@interfaces/readcomicsonline.interface.js";

/** The absolute address of a picture, or null when there is none. */
function absolute(url: string | null | undefined, base: string): string | null {
  const raw = String(url ?? "").trim();

  if (!raw) return null;

  if (/^https?:\/\//i.test(raw)) return raw;

  try {
    return new URL(raw, base).toString();
  } catch {
    return null;
  }
}

const readComicsOnlineParser = {
  /** A card in the listing of the comics. */
  seriesItem(raw: IRcoComic, site: string) {
    const title = String(raw?.title ?? "").trim();

    return {
      /** The id of a comic is its own address. */
      id: raw?.slug ?? "",
      title,
      alt_title: null,
      poster: absolute(raw?.poster, site),
      banner: null,
      description: null,
      /** These are the western comics; the shelf they stand on is the shelf of the books. */
      kind: "manga" as const,
      status: "ongoing",
      year: null,
      total_chapters: null,
      genres: [] as string[],
      latest_chapter_number: null,
      latest_release_date: null,
      url: raw?.url ?? null,
    };
  },

  /** One comic, with its chapters. */
  details(raw: IRcoComicDetail, site: string) {
    const book = this.seriesItem(
      { slug: raw?.slug, title: raw?.title, poster: raw?.poster, url: `${site}/comic/${raw?.slug}` },
      site,
    );

    const status = String(raw?.status ?? "").toLowerCase();
    const chapters: IRcoChapter[] = raw?.chapters ?? [];

    return {
      ...book,
      poster: absolute(raw?.poster, site) ?? book.poster,
      description: raw?.synopsis ?? null,
      status: status.includes("complete") ? "completed" : "ongoing",
      author: raw?.author ?? null,
      genres: (raw?.genres ?? []).map((genre) => String(genre ?? "").trim()).filter(Boolean),
      total_chapters: chapters.length || null,
      latest_chapter_number: chapters.length || null,
      url: `${site}/comic/${raw?.slug}`,
      episodeList: chapters.map((chapter) => ({
        id: chapter?.id ?? "",
        number: null,
        title: chapter?.title ?? null,
        release_date: chapter?.date ?? null,
        thumbnail: null,
      })),
    };
  },

  /**
   * The pictures of a chapter.
   *
   * The site names them on its cdn, and they stay there: the browser
   * fetches them itself.
   */
  pages(raw: { pages: string[] }, chapterId: string) {
    const pageList = (raw?.pages ?? []).map((page) => String(page ?? "").trim()).filter(Boolean);

    return {
      id: chapterId,
      number: null,
      title: null,
      pageList,
      page_count: pageList.length,
    };
  },
};

export default readComicsOnlineParser;
