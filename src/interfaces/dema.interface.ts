/**
 * The shapes dema737ch.my.id hands out.
 *
 * The site is a small php app, not a blog: every episode and every
 * film is a "watch" page, and a watch page is addressed by its slug
 * ("?watch=eps-937-sub"). Two things follow from that and shape this
 * file:
 *
 *   - a franchise ("Doraemon") is a series of the catalogue, and its
 *     episodes are the watch pages that belong to it
 *   - a film ("Movie") is a title of its own, with one watch page
 *
 * The site names no genre, so the genre of a page is an empty list
 * rather than an invention.
 */

// -----------------------------------------

/**
 * A card in a listing: an episode or a film.
 */
export interface IDemaCard {
  title: string;
  /** The slug the page of the item is addressed by. */
  slug: string;
  /** The franchise the item belongs to, as the site writes it. */
  franchise: string;
  /** "TV Series", "Movie" or "Special" - empty when the card says nothing. */
  category: string;
  /** The number of the episode, empty for a film. */
  episodeNumber: string;
  poster: string | null;
  /** The little summary the card carries, when it carries one. */
  synopsis: string | null;
  /** The address of the page of the item. */
  url: string;
}

/**
 * One entry of the list of titles: a franchise, or a film.
 */
export interface IDemaListItem {
  title: string;
  /** "series" for a franchise, "movie" for a film. */
  kind: "series" | "movie";
  /** The id of the item: the name of the franchise, or the slug of the film. */
  slug: string;
  /** The franchise the item belongs to. */
  franchise: string;
  /** "TV Series", "Movie" or "Special". */
  category: string;
  poster: string | null;
  /** When the item was uploaded; null when the listing does not say. */
  airedAt: string | null;
  /** How many episodes the item has: the episodes of a series, one for a film. */
  episodeCount: number | null;
  /** The address of the item on the site. */
  url: string;
}

/**
 * One episode of a series.
 */
export interface IDemaEpisode {
  episodeNumber: string;
  title: string;
  slug: string;
  poster: string | null;
  /** When the episode was uploaded; a listing does not say, so it is null. */
  airedAt: string | null;
  /** "TV Series", "Movie" or "Special" - empty when the card says nothing. */
  category: string;
  url: string;
}

/**
 * One link of one quality.
 */
export interface IDemaDownloadLink {
  title: string;
  url: string;
}

/**
 * One quality, and the links that offer it.
 */
export interface IDemaDownloadQuality {
  /** The label of the quality, as the page writes it: "720p (HD)". */
  title: string;
  size: string | null;
  /** The note of the page: "Direkomendasikan", "Hemat Kuota". */
  note: string | null;
  urlList: IDemaDownloadLink[];
}

/**
 * The download panel of a page: the links, by quality.
 */
export interface IDemaDownload {
  title: string;
  qualityList: IDemaDownloadQuality[];
}

/**
 * The episode before, or the episode after.
 */
export interface IDemaNeighbour {
  title: string;
  slug: string;
  url: string;
}

/**
 * A watch page: an episode or a film.
 */
export interface IDemaDetails {
  title: string;
  /** The slug the page is addressed by. */
  slug: string;
  kind: "series" | "movie";
  /** "TV Series", "Movie" or "Special". */
  category: string;
  /** The franchise the page belongs to. */
  franchise: string;
  poster: string | null;
  synopsis: ISynopsis;
  /** When the page was uploaded, ISO. */
  airedAt: string;
  /** The same date, in the spelling the catalogue reads. */
  aired_at: string;
  episodeNumber: string;
  /** The site names no genre, so the list is empty. */
  genre: string[];
  /** "SUB INDO" or "DUB INDO", when the page says. */
  audio: string;
  /** The address of the player on the page, so it can play in place. */
  streamingUrl: string | null;
  download: IDemaDownload[];
  /** The episodes of the franchise, as the page lists them. */
  episodeList: IDemaEpisode[];
  prevEpisode: IDemaNeighbour | null;
  nextEpisode: IDemaNeighbour | null;
  /** The address of the page on the site. */
  url: string;
}

/**
 * A franchise: the series, and the episodes of it.
 */
export interface IDemaSeriesDetails {
  title: string;
  kind: "series";
  /** The name the site knows the franchise by. */
  franchise: string;
  poster: string | null;
  synopsis: ISynopsis;
  /** When the newest episode of the franchise was uploaded. */
  airedAt: string | null;
  /** How many episodes the franchise has on the site. */
  episodeCount: number;
  episodeList: IDemaEpisode[];
}
