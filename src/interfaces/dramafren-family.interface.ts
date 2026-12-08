/**
 * The three sisters of DramaFren: what a listing, a drama and a video
 * answer with.
 */

export interface IFamilyDrama {
  /** The id the site gives the drama. */
  id: string;
  title: string;
  poster: string | null;
  /** How many episodes the card says, when it says. */
  episodeCount: number | null;
  /** The address of the drama on the site. */
  url: string;
  episodes?: IFamilyEpisode[];
}

export interface IFamilyEpisode {
  /** The number the reader sees (from one). */
  number: number;
  /** The number the site asks for (goodshort counts from zero). */
  id: string;
  name: string | null;
}

export interface IFamilyVideo {
  url: string | null;
  qualities: { quality: string; url: string }[];
  type: "hls" | "mp4";
}
