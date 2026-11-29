/**
 * The shapes anoboy.at hands out.
 *
 * The site is a WordPress blog: every episode and every movie is a
 * post. Two things follow from that and shape this file:
 *
 *   - a post is identified by its year, its month and its slug, so an
 *     id has to carry all three (`2026/11/black-clover-season-2-episode-9`)
 *   - a post can be an episode or a movie, and the two are listed
 *     apart, so a card has to say which kind it is
 */

// -----------------------------------------

export interface ITextAnimeCard {
  title: string;
  animeId: string;
  anoboyUrl?: string | undefined;
}

/**
 * One series in the airing chart: which day it airs, and at what
 * hour.
 */
export interface IScheduleItem extends ITextAnimeCard {
  /** The hour it airs, as the site writes it: "00:00 Wib". */
  time: string;
}

export interface IScheduleDay {
  /** The day, in English: "Monday". */
  day: string;
  animeList: IScheduleItem[];
}

/**
 * A card in the listing of posts.
 */
export interface IRecentEpisodeCard extends ITextAnimeCard {
  episodeNumber: string;
  /** The date the post went up, which is when the episode aired. */
  airedAt: string;
  poster: string | null;
}

export interface IRecentMovieCard extends ITextAnimeCard {
  poster: string | null;
  airedAt: string;
}

export interface IHome {
  recentEpisodeList: IRecentEpisodeCard[];
  recentMovieList: IRecentMovieCard[];
}

/**
 * One hoster's links for one quality.
 *
 * The site lists the same file under several quality names, and one
 * of them may be a placeholder: a link of "none" means the quality is
 * not there, so it is dropped rather than handed on as a link.
 */
export interface IAnoboyLink {
  title: string;
  url: string;
}

export interface IAnoboyQuality {
  /** The hoster name, as the page writes it: "Gofile", "M4U", "Mirror". */
  title: string;
  qualityList: IAnoboyLink[];
}

export interface IAnoboyFormat {
  title: string;
  qualityList: IAnoboyQuality[];
}

export interface IAnoboyDetails {
  title: string;
  animeId: string;
  /** "movie" or "episode" - the site mixes both in one listing. */
  kind: "movie" | "episode";
  poster: string | null;
  synopsis: ISynopsis;
  /** The post's own date, ISO. */
  airedAt: string;
  episodeNumber: string;
  genreList: string[];
  /** The series an episode belongs to; empty for a movie. */
  seriesName: string;
  download: IAnoboyFormat[];
  prevEpisode: ITextAnimeCard | null;
  nextEpisode: ITextAnimeCard | null;
}

export interface IAnoboySeriesEpisode {
  episodeNumber: string;
  title: string;
  postId: number;
  postSlug: string;
  /** The path of the post on the site: "/2026/11/black-clover-episode-9/". */
  postPath: string;
  airedAt: string | null;
}

export interface IAnoboySeriesDetail {
  title: string;
  seriesSlug: string;
  kind: "movie" | "episode";
  poster: string | null;
  synopsis: string | null;
  /** The date of the newest episode. */
  airedAt: string | null;
  episodeCount: number;
  episodeList: IAnoboySeriesEpisode[];
}

export interface IAnoboyListItem {
  title: string;
  animeId: string;
  kind: "movie" | "episode";
  poster: string | null;
  airedAt: string;
  episodeNumber: string;
  anoboyUrl?: string | undefined;
}
