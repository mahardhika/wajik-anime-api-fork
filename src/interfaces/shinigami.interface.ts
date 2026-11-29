/**
 * The shapes the shinigami api hands out.
 *
 * The site is a reading site, so its "series" are books and its
 * "episodes" are chapters. Two things in the api say what a book is:
 *
 *   - `country_id` says where the book comes from - "JP", "KR", "CN" -
 *     and that is what tells a manga from a manhwa
 *   - the cover is on the cdn of the site, so a cover is a url of its
 *     own and never a path to be joined
 *
 * A chapter carries the id of its book and the id of the chapter, and
 * the pages of a chapter are named by the api - the cdn holds the
 * pictures, the api only names them.
 */

// -----------------------------------------

/** One book in the listing of the api. */
export interface IShinigamiManga {
  manga_id: string;
  title: string;
  alternative_title: string | null;
  description: string | null;
  /** "JP", "KR", "CN" - where the book comes from. */
  country_id: string | null;
  /** The wide cover. */
  cover_image_url: string | null;
  /** The tall cover, the one the grid shows. */
  cover_portrait_url: string | null;
  release_year: number | null;
  /** 1 while the book is still running. */
  status: number | null;
  total_chapters: number | null;
  latest_chapter_id: string | null;
  latest_chapter_number: number | null;
  latest_chapter_time: string | null;
  view_count: number | null;
  user_rate: number | null;
  /** The tags of the book, by their name: "Artist", "Genre", ... */
  taxonomy: Record<string, Array<{ name: string; slug: string }>> | null;
  created_at: string | null;
  updated_at: string | null;
}

// -----------------------------------------

/** One chapter in the listing of a book. */
export interface IShinigamiChapter {
  chapter_id: string;
  manga_id: string;
  chapter_title: string | null;
  chapter_number: number | null;
  thumbnail_image_url: string | null;
  view_count: number | null;
  release_date: string | null;
}

// -----------------------------------------

/** The pages of one chapter. */
export interface IShinigamiPages {
  chapter_id: string;
  manga_id: string;
  chapter_number: number | null;
  chapter_title: string | null;
  /** Where the pictures of the chapter live. */
  base_url: string | null;
  /** The folder of the chapter, and the name of every page inside it. */
  chapter: {
    path: string | null;
    data: string[] | null;
  } | null;
}

// -----------------------------------------

/** The envelope the api answers with. */
export interface IShinigamiEnvelope<T> {
  retcode: number;
  message: string;
  meta?: Record<string, any>;
  data: T;
}
