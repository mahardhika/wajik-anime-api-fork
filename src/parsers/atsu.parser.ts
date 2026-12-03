/**
 * The catalogue's shape of what atsu.moe hands out.
 *
 * The site says what a book is in its own word - "Manga", "Manwha",
 * "OEL" or "Novel" - and that word is followed: a manga is a manga and
 * a manhwa is a manhwa, so the shelves of the catalogue can be filled
 * from what the site itself says. A novel is not a comic at all, so it
 * is not put on a shelf of comics.
 *
 * The pictures are paths, and the cdn of the site holds them, so a
 * picture is the path joined to the cdn. Nothing is downloaded: the
 * browser fetches the picture from the cdn, where it already is.
 *
 * The poster is written in two ways by the site - a path with "/static"
 * in it, and an object with a path in it - so the path is put in one
 * shape before it is made an address.
 */

import { atsuCdn } from "@configs/atsu.config.js";
import type {
  IAtsuBook,
  IAtsuChapter,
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

  // An original book of the west is a comic, and the shelves of the
  // catalogue have two of them - so it shares the shelf of the other
  // comics that are not japanese.
  if (word.startsWith("oel") || word.startsWith("ole")) {
    return "manhwa";
  }

  return "manga";
}

/** Is this book a comic? A novel is not one. */
export function isComic(raw: IAtsuBook | null | undefined): boolean {
  const medium = String(raw?.medium ?? "").trim().toLowerCase();

  if (!medium) return true;

  return medium === "comic" || medium === "manga" || medium === "comics";
}

/**
 * The path of the poster, in one shape.
 *
 * The search of the site writes "/static/posters/x.jpg" and the page
 * of a book writes "posters/x.jpg" in an object - and the pictures
 * live under "/static" of the cdn, so the missing half is added here.
 */
function posterPath(
  raw: IAtsuBook | null | undefined,
  size: "image" | "smallImage" | "mediumImage" = "image",
): string | null {
  const poster = (raw as IAtsuBook | null)?.poster;

  if (poster && typeof poster === "object") {
    const path = String(poster[size] ?? poster.image ?? poster.largeImage ?? "").trim();

    if (!path) return null;

    return path.startsWith("/") ? path : `/static/${path}`;
  }

  // The search of the site writes the poster as a path, and the sizes
  // of it as paths beside it.
  const plain = String(poster ?? "").trim();

  if (size === "smallImage") {
    const small = String((raw as IAtsuBook | null)?.posterSmall ?? "").trim();
    if (small) return small.startsWith("/") ? small : `/static/${small}`;
  }

  if (size === "mediumImage") {
    const medium = String((raw as IAtsuBook | null)?.posterMedium ?? "").trim();
    if (medium) return medium.startsWith("/") ? medium : `/static/${medium}`;
  }

  if (!plain) return null;

  if (plain.startsWith("/")) return plain;

  return `/static/${plain}`;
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

/** The genres of a book: the site names them either way. */
function genresOf(raw: IAtsuBook | null | undefined): string[] {
  const fromGenres = Array.isArray(raw?.genres)
    ? raw.genres.map((genre) => String((genre as { name?: string })?.name ?? "").trim())
    : [];

  const fromTags = Array.isArray(raw?.tags)
    ? raw.tags.map((tag) => String((tag as { name?: string })?.name ?? tag ?? "").trim())
    : [];

  return [...new Set([...fromGenres, ...fromTags].filter(Boolean))];
}

/**
 * The chapters of a book, oldest first.
 *
 * A reader opens a book at its first chapter, so the rail of the
 * chapters is read from the bottom of the stack upward - and the
 * chapters are ordered by the number of the chapter.
 *
 * Two groups of translators can put up a chapter with the same
 * number, so the chapters of one number keep the order they came in
 * - and the one that came in first stays first.
 */
export function sortChapters(chapters: IAtsuChapter[] | null | undefined): IAtsuChapter[] {
  return [...(chapters ?? [])].sort((a, b) => {
    const an = Number(a?.number ?? 0);
    const bn = Number(b?.number ?? 0);

    if (an !== bn) return an - bn;

    // The sort of javascript keeps the order of the chapters that
    // carry the same number - so nothing is written here.
    return 0;
  });
}

const atsuParser = {
  /** A card in the catalogue. */
  seriesItem(raw: IAtsuBook) {
    const page = raw as IAtsuBook;

    return {
      /** The id of the book is the short string the site knows it by. */
      id: raw?.id ?? "",
      title: String(raw?.title ?? "").trim(),
      alt_title: raw?.englishTitle ?? null,
      poster: absolute(posterPath(raw)),
      /**
       * The poster of the grid.
       *
       * The full picture of a poster is around two megabytes, and a
       * grid shows two dozen of them - so the grid takes the small
       * one, and the cdn of the site is asked for far less.
       */
      poster_small: absolute(posterPath(raw, "smallImage")),
      poster_medium: absolute(posterPath(raw, "mediumImage")),
      description: raw?.synopsis ?? null,
      /** The word of the site: "Manga", "Manwha", "OEL". */
      type: raw?.type ?? null,
      /** "Comic" or "Novel". */
      medium: raw?.medium ?? null,
      kind: kindForType(raw?.type),
      status: String(raw?.status ?? "").trim() || null,
      year: raw?.year ?? null,
      rating: raw?.mbRating ?? null,
      authors: Array.isArray(raw?.authors)
        ? raw.authors.map((author) =>
            String((author as { name?: string })?.name ?? (author as string) ?? "").trim(),
          )
        : [],
      genres: genresOf(raw),
      /** A book that is only for grown readers is not put in the grid. */
      adult: raw?.isAdult === true,
      total_chapters: page?.totalChapterCount ?? null,
      url: raw?.id ? `https://atsu.moe/manga/${raw.id}` : null,
    };
  },

  /** One book, with its chapters. */
  details(raw: IAtsuBook, chapters: IAtsuChapter[]) {
    const book = this.seriesItem(raw);

    return {
      ...book,
      episodeList: sortChapters(chapters).map((chapter) => ({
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