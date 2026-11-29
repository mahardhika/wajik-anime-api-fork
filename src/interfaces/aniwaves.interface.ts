/**
 * The shapes aniwaves.tv hands out.
 *
 * The site is a catalogue of titles, and every title is a number: the
 * page of a title is "/watch/<slug>-<id>", and the id is what the
 * site itself reads - the slug in the address is decoration, and any
 * slug answers for the same title.
 *
 * Two things follow from that and shape this file:
 *
 *   - a title is identified by its number, and the number is short
 *   - the episodes of a title are not in the page of the title: they
 *     are fetched with a call of their own, and so are the servers
 *     of an episode
 */

/**
 * One title in a listing.
 */
export interface IAniwavesCard {
  title: string;
  /** The number of the title: "82776". */
  animeId: string;
  poster: string | null;
  /** The kind of the title, as the site writes it: "TV", "Movie". */
  type: string;
  /** How many episodes are out in the language with subtitles. */
  subEpisodeCount: number | null;
  /** How many episodes are out in the dubbed language. */
  dubEpisodeCount: number | null;
  /** How many episodes the title has in all; null when the site does not say. */
  totalEpisodeCount: number | null;
  genreList: string[];
  /** The path of the page of the title on the site. */
  href: string;
}

/**
 * The newest titles of the home page.
 */
export interface IAniwavesHome {
  recentEpisodeList: IAniwavesCard[];
}

/**
 * One episode of a title.
 */
export interface IAniwavesEpisode {
  episodeNumber: string;
  title: string;
  /** The date the episode aired, ISO. */
  airedAt: string | null;
  /** The slug of the episode on the site: "1", "2", ... */
  slug: string;
  /** The path of the episode on the site: "/watch/82776/ep-1". */
  path: string;
  /** How long the episode runs, in seconds. */
  duration: number | null;
  /** Is there a subtitled version? */
  sub: boolean;
  /** Is there a dubbed version? */
  dub: boolean;
}

/**
 * One server of an episode.
 *
 * The site lists the servers of an episode by the kind of their
 * language - "sub", "ssub" (the soft subs), "dub" - and each server
 * holds a token instead of an address. The address is handed out by
 * another call, one call per token.
 */
export interface IAniwavesServer {
  /** The name of the server: "Vidplay", "MyCloud", "DGHG", ... */
  title: string;
  /** The kind of the language: "sub", "ssub" or "dub". */
  type: string;
  /** The token the site uses to hand out the address. */
  linkId: string;
  /** The address of the file, once the site has given it. */
  url: string | null;
}

/**
 * One link of one group of links.
 */
export interface IAniwavesLink {
  title: string;
  url: string;
}

/**
 * The links of one kind of language.
 */
export interface IAniwavesQuality {
  /** The kind of the language, as the site writes it: "SUB", "DUB". */
  title: string;
  qualityList: IAniwavesLink[];
}

/**
 * The links of an episode, the way the catalogue holds them.
 */
export interface IAniwavesFormat {
  title: string;
  qualityList: IAniwavesQuality[];
}

/**
 * One title, with everything the catalogue wants to know about it.
 */
export interface IAniwavesDetails {
  title: string;
  animeId: string;
  poster: string | null;
  /** The kind of the title, as the site writes it: "TV", "Movie". */
  type: string;
  /** Whether the title is still airing: "Airing", "Finished". */
  status: string;
  /** The genres of the title. */
  genre: string[];
  synopsis: ISynopsis;
  /** The date the episode this detail is about aired, ISO. */
  airedAt: string;
  /** The date the title itself started airing, ISO. */
  premieredAt: string;
  /** The number of the episode this detail is about. */
  episodeNumber: string;
  /** The title of the episode this detail is about. */
  episodeTitle: string;
  episodeCount: number;
  episodeList: IAniwavesEpisode[];
  /** The media of the episode, as the catalogue holds them. */
  download: IAniwavesFormat[];
  /** Every server of the episode, with the ones that have no address yet. */
  serverList: IAniwavesServer[];
  /** The address of the first server that has one. */
  streamingUrl: string | null;
  /** The address of the page of the title on the site. */
  sourceUrl: string;
}
