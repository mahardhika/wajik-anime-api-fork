/**
 * The catalogue's shape of what the shinigami api hands out.
 *
 * The api speaks in its own words - "manga_id", "chapter_number", a
 * taxonomy of tags - and the catalogue speaks in the words of every
 * other source. This is the place where the two meet.
 *
 * Two decisions live here:
 *
 *   - what a book is. The api says where the book comes from, and
 *     that is the word to follow: a book from Japan is a manga, and a
 *     book from Korea or China is a manhwa. The title does not say
 *     that, so the title is not asked.
 *   - where the pictures are. The api names the pages of a chapter,
 *     and the cdn of the site holds them, so a page is the name
 *     joined to the place the api gave - and the picture is fetched by
 *     the browser from there, not copied here.
 */

import type {
  IShinigamiChapter,
  IShinigamiManga,
  IShinigamiPages,
} from "@interfaces/shinigami.interface.js";

/**
 * What kind of book this is.
 *
 * The api says where the book comes from: "JP" is a manga, "KR" and
 * "CN" are manhwa. A book that says nothing is read as a manga - the
 * site is mostly chinese and korean, and a manga is the base form.
 */
export function kindForCountry(countryId: string | null | undefined): "manga" | "manhwa" {
  const code = String(countryId ?? "").trim().toUpperCase();

  if (code === "KR" || code === "CN") return "manhwa";

  return "manga";
}

/** The genres of a book, out of its taxonomy. */
function genresOf(taxonomy: Record<string, Array<{ name: string }>> | null | undefined): string[] {
  const genres = taxonomy?.Genre ?? taxonomy?.genre ?? [];

  return genres.map((genre) => String(genre?.name ?? "").trim()).filter(Boolean);
}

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

const shinigamiParser = {
  /** A card in the listing of the books. */
  seriesItem(raw: IShinigamiManga, baseUrl: string) {
    const title = String(raw?.title ?? "").trim();

    return {
      /** The id of the book is its own address. */
      id: raw?.manga_id ?? "",
      title,
      alt_title: raw?.alternative_title ?? null,
      poster: absolute(raw?.cover_portrait_url, baseUrl),
      banner: absolute(raw?.cover_image_url, baseUrl),
      description: raw?.description ?? null,
      /** Where the book comes from: "JP", "KR", "CN". */
      country: raw?.country_id ?? null,
      kind: kindForCountry(raw?.country_id),
      /** 1 while the book is still running. */
      status: raw?.status === 1 ? "ongoing" : "completed",
      year: raw?.release_year ?? null,
      total_chapters: raw?.total_chapters ?? null,
      genres: genresOf(raw?.taxonomy),
      latest_chapter_number: raw?.latest_chapter_number ?? null,
      latest_release_date: raw?.latest_chapter_time ?? null,
      url: raw?.manga_id ? `${baseUrl}/series/${raw.manga_id}` : null,
    };
  },

  /** One book, with its chapters. */
  details(raw: IShinigamiManga, chapters: IShinigamiChapter[], baseUrl: string) {
    const book = this.seriesItem(raw, baseUrl);

    return {
      ...book,
      episodeList: chapters.map((chapter) => ({
        id: chapter?.chapter_id ?? "",
        number: chapter?.chapter_number ?? null,
        title: chapter?.chapter_title ?? null,
        release_date: chapter?.release_date ?? null,
        thumbnail: absolute(chapter?.thumbnail_image_url, baseUrl),
      })),
    };
  },

  /**
   * The pages of a chapter.
   *
   * The api gives the place of the pictures and the name of every
   * page, so a page is the two joined. The pictures stay where they
   * are: the browser fetches them from the cdn of the site.
   */
  pages(raw: IShinigamiPages) {
    const base = String(raw?.base_url ?? "").trim();
    const folder = String(raw?.chapter?.path ?? "").trim();

    const pageList = (raw?.chapter?.data ?? [])
      .map((name) => {
        const file = String(name ?? "").trim();

        if (!file) return null;

        try {
          return new URL(`${folder}${file}`, base).toString();
        } catch {
          return null;
        }
      })
      .filter(Boolean) as string[];

    return {
      id: raw?.chapter_id ?? "",
      number: raw?.chapter_number ?? null,
      title: raw?.chapter_title ?? null,
      pageList,
      page_count: pageList.length,
    };
  },
};

export default shinigamiParser;
