/** One comic of the listing. */
export interface IRcoComic {
  slug: string;
  title: string;
  poster: string;
  url: string;
}

/** One chapter of a comic. */
export interface IRcoChapter {
  id: string;
  title: string;
  date: string;
  url: string;
}

/** A comic with everything that is known about it. */
export interface IRcoComicDetail {
  slug: string;
  title: string;
  poster: string;
  status: string;
  genres: string[];
  author: string;
  synopsis: string;
  chapters: IRcoChapter[];
}

/** The pictures of one chapter. */
export interface IRcoPages {
  pages: string[];
}
