/**
 * The catalogue's shape of what atsu.moe hands out.
 *
 * The site says what a book is in its own word - "Manga", "Manhwa" or
 * "Novel" - and that word is followed: a manga is a manga and a
 * manhwa is a manhwa, so the shelves of the catalogue can be filled
 * from what the site itself says.
 *
 * The pictures are paths, and the cdn of the site holds them, so a
 * picture is the path joined to the cdn. Nothing is downloaded: the
 * browser fetches the picture from the cdn, where it already is.
 */

import { atsuCdn } from "@configs/atsu.config.js";
import type {
  IAtsuChapter,
  IAtsuDocument,
  IAtsuPage,
  IAtsuRead,
} from "@interfaces/atsu.interface.js";

/**
 * What kind of book this is.
 *
 * The site writes the kind itself. A novel is not a comic, so it is
 * not a manga either - but the site is a place of comics, so a book
 * that names no kind is read as a manga.
 */
export function kindForType(type: string | null | undefined): "manga" | "manhwa" {
  // The site spells the word its own way: "Manhwa" beside "Manwha",
  // so the spelling is not compared letter by letter but read for the
  // shape of it.
  const word = String(type ?? "").trim().toLowerCase().replace(/[^a-z]/g, "");

  if (word.startsWith("man") && (word.includes("hwa") || word.includes("hua") || word.includes("wha"))) {
    return "manhwa";
  }

  if (word.includes("webtoon") || word.includes("toon")) {
    return "manhwa";
  }

  return "manga";
}

/** The absolute address of a picture, or null when there is none. */
function absolute(path: string | null | undefined): string | null {
  const raw = String(path ?? "").trim();

  if (!raw) return null;

  if (/^https?:\/\//i.test(raw)) return raw;

  try {
    return new URL(raw, atsuCdn).toString();
  } catch {
    return null;
  }
}

const atsuParser = {
  /** A card in the catalogue. */
  seriesItem(raw: IAtsuDocument) {
    return {
      /** The id of the book is the short string the site knows it by. */
      id: raw?.id ?? "",
      title: String(raw?.title ?? "").trim(),
      alt_title: raw?.englishTitle ?? null,
      poster: absolute(raw?.poster ?? raw?.posterMedium ?? raw?.posterSmall),
      description: null,
      /** The word of the site: "Manga", "Manhwa", "Novel". */
      type: raw?.type ?? null,
      kind: kindForType(raw?.type),
      status: String(raw?.status ?? "").trim() || null,
      year: raw?.year ?? null,
      rating: raw?.mbRating ?? null,
      authors: raw?.authors ?? [],
      /** A book that is only for grown readers is not put in the grid. */
      adult: raw?.isAdult === true,
      url: raw?.id ? `https://atsu.moe/manga/${raw.id}` : null,
    };
  },

  /** One book, with its chapters. */
  details(raw: IAtsuDocument, chapters: IAtsuChapter[]) {
    const book = this.seriesItem(raw);

    return {
      ...book,
      episodeList: chapters.map((chapter) => ({
        id: chapter?.id ?? "",
        number: chapter?.number ?? null,
        title: chapter?.title ?? null,
        release_date: chapter?.createdAt ?? null,
        page_count: chapter?.pageCount ?? null,
      })),
    };
  },

  /** The pages of a chapter. */
  pages(raw: IAtsuRead) {
    const chapter = raw?.readChapter ?? null;

    const pageList = (chapter?.pages ?? [])
      .map((page: IAtsuPage) => absolute(page?.image))
      .filter(Boolean) as string[];

    return {
      id: chapter?.id ?? "",
      number: chapter?.number ?? null,
      title: chapter?.title ?? null,
      pageList,
      page_count: pageList.length,
    };
  },
};

export default atsuParser;
