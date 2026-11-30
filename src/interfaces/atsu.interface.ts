/**
 * The shapes atsu.moe hands out.
 *
 * The site is a reading site with its own api. Three of its answers
 * matter here:
 *
 *   - the search of the catalogue answers with hits, and every hit
 *     carries a document: the id of the book, its title, its poster
 *     (a path, so the cdn of the site has to be named to make it an
 *     address), and its type - "Manga", "Manhwa" or "Novel"
 *   - the chapters of a book answer with the chapters, each with its
 *     own id, its number and the date it was put up
 *   - the pages of a chapter answer with the pages, each with the path
 *     of its picture on the cdn of the site
 *
 * The site and the api of mangabaka speak in two different id worlds:
 * the site knows a book by a short string ("2VgNt"), and the reader
 * only takes that one.
 */

// -----------------------------------------

/** One book in the catalogue of the site. */
export interface IAtsuDocument {
  id: string;
  title: string;
  englishTitle: string | null;
  authors: string[] | null;
  /** The path of the poster - the cdn of the site holds it. */
  poster: string | null;
  posterSmall: string | null;
  posterMedium: string | null;
  /** "Manga", "Manhwa" or "Novel". */
  type: string | null;
  /** "Comic" or "Novel". */
  medium: string | null;
  isAdult: boolean | null;
  status: string | null;
  year: number | null;
  mbRating: number | null;
  popularity: string | null;
  dateAdded: number | null;
}

// -----------------------------------------

/** The poster of a book, in every size the site keeps it. */
export interface IAtsuPoster {
  id?: string | null;
  image?: string | null;
  smallImage?: string | null;
  mediumImage?: string | null;
  largeImage?: string | null;
}

/**
 * The page of one book.
 *
 * The site answers a book with this when it is asked for by its id -
 * and it carries more than the search does: the summary of the book,
 * its genres, and the chapters of it.
 */
export interface IAtsuMangaPage {
  id: string;
  title: string | null;
  englishTitle: string | null;
  /** "Manga", "Manwha", "OEL" ... */
  type: string | null;
  /** "Comic" or "Novel" - a novel is not a comic. */
  medium: string | null;
  status: string | null;
  synopsis: string | null;
  isAdult: boolean | null;
  poster: IAtsuPoster | string | null;
  genres?: Array<{ name: string }> | null;
  tags?: string[] | null;
  authors?: Array<{ name: string }> | null;
  totalChapterCount: number | null;
  chapters?: IAtsuChapter[] | null;
}

/**
 * A book, in the shape the two answers of the site give it.
 *
 * The search of the catalogue and the page of a book carry different
 * halves of a book, so a book is read as the sum of the two - and
 * every half is optional, because every answer carries only some of
 * them.
 */
export interface IAtsuBook {
  id: string;
  title?: string | null;
  englishTitle?: string | null;
  authors?: Array<string | { name?: string }> | null;
  /** A path, or the object of every size of it. */
  poster?: IAtsuPoster | string | null;
  posterSmall?: string | null;
  posterMedium?: string | null;
  type?: string | null;
  medium?: string | null;
  isAdult?: boolean | null;
  status?: string | null;
  year?: number | null;
  mbRating?: number | null;
  synopsis?: string | null;
  genres?: Array<{ name?: string }> | null;
  tags?: Array<string | { name?: string }> | null;
  totalChapterCount?: number | null;
}

// -----------------------------------------

/** One chapter of a book. */
export interface IAtsuChapter {
  id: string;
  title: string | null;
  number: number | null;
  index: number | null;
  pageCount: number | null;
  createdAt: string | null;
}

// -----------------------------------------

/** One page of a chapter. */
export interface IAtsuPage {
  id: string;
  /** The path of the picture - the cdn of the site holds it. */
  image: string | null;
  number: number | null;
  width: number | null;
  height: number | null;
}

// -----------------------------------------

/** The answer of the catalogue search. */
export interface IAtsuSearch {
  found: number;
  hits: Array<{ document: IAtsuDocument }>;
}

/** The answer of the chapters of a book. */
export interface IAtsuChapters {
  chapters: IAtsuChapter[];
  pages: number;
  page: number;
}

/** The answer of the pages of a chapter. */
export interface IAtsuRead {
  readChapter: {
    id: string;
    number: number | null;
    title: string | null;
    scanlationMangaId: string | null;
    pages: IAtsuPage[];
  } | null;
}
