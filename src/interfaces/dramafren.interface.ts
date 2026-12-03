/** One drama of the list. */
export interface IDramafrenDrama {
  /** The number the site gives the drama. */
  book: string;
  title: string;
  poster: string;
  /** How many episodes the drama has. */
  episodes: number | null;
  genres: string[];
}

/** One episode, with the addresses of its videos. */
export interface IDramafrenEpisode {
  id: string;
  /** The word of the site: "EP 1". */
  name: string;
  /** The number of the episode, out of the word above. */
  number: number | null;
  /** The video of the episode, by quality. */
  sources: Record<string, string>;
}

/** A drama with its episodes. */
export interface IDramafrenDetail {
  book: string;
  title: string;
  poster: string;
  genres: string[];
  /** The story of the drama, in the words of the site. */
  synopsis: string;
  episodes: IDramafrenEpisode[];
}
