/**
 * The catalogue's shape of what the site of the chinese dramas hands
 * out.
 *
 * The site speaks in its own words - a number for a drama, "EP 1" for
 * an episode, a video of a few qualities - and the catalogue speaks in
 * the words of every other source. This is the place where the two
 * meet.
 *
 * A drama is watched and not read, so it is a series of its own kind:
 * the shelf of the chinese dramas.
 */

import type {
  IDramafrenDetail,
  IDramafrenDrama,
  IDramafrenEpisode,
} from "@interfaces/dramafren.interface.js";

/** The absolute address of a picture, or null when there is none. */
function absolute(url: string | null | undefined, base: string): string | null {
  const raw = String(url ?? "").trim();

  if (!raw) return null;

  if (/^https?:\/\//i.test(raw)) return raw;

  try {
    return new URL(raw, base).toString();
  } catch {
    return null;
  }
}

/** The best video of an episode: the sharpest one that is there. */
function bestSource(sources: Record<string, string>): string | null {
  for (const quality of ["1080", "720", "540", "auto"]) {
    const url = sources?.[quality];
    if (typeof url === "string" && url.startsWith("https://")) return url;
  }

  const first = Object.values(sources ?? {}).find(
    (url) => typeof url === "string" && url.startsWith("https://"),
  );

  return first ?? null;
}

const dramafrenParser = {
  /** A card in the list of the dramas. */
  seriesItem(raw: IDramafrenDrama, site: string) {
    const title = String(raw?.title ?? "").trim();

    return {
      /** The id of a drama is the number the site gives it. */
      id: raw?.book ?? "",
      title,
      alt_title: null,
      poster: absolute(raw?.poster, site),
      banner: null,
      description: null,
      /** These are the chinese dramas; they stand on a shelf of their own. */
      kind: "dracin" as const,
      status: "ongoing",
      year: null,
      total_chapters: raw?.episodes ?? null,
      genres: (raw?.genres ?? []).map((genre) => String(genre ?? "").trim()).filter(Boolean),
      latest_chapter_number: null,
      latest_release_date: null,
      url: site,
    };
  },

  /** One drama, with its episodes. */
  details(raw: IDramafrenDetail, site: string) {
    const drama = this.seriesItem(
      {
        book: raw?.book,
        title: raw?.title,
        poster: raw?.poster,
        episodes: raw?.episodes?.length ?? null,
        genres: raw?.genres,
      },
      site,
    );

    const episodes: IDramafrenEpisode[] = raw?.episodes ?? [];

    return {
      ...drama,
      poster: absolute(raw?.poster, site) ?? drama.poster,
      description: raw?.synopsis ?? null,
      total_chapters: episodes.length || drama.total_chapters,
      latest_chapter_number: episodes.length || null,
      genres: (raw?.genres ?? []).map((genre) => String(genre ?? "").trim()).filter(Boolean),
      url: site,
      episodeList: episodes.map((episode) => ({
        id: episode?.id ?? "",
        number: episode?.number ?? null,
        title: episode?.name ?? null,
        release_date: null,
        thumbnail: null,
        /** The video of the episode: the sharpest one the site has. */
        stream: bestSource(episode?.sources ?? {}),
      })),
    };
  },

  /** The pages of a chapter - a drama has none: it is watched. */
  pages() {
    return { id: "", number: null, title: null, pageList: [], page_count: 0 };
  },
};

export default dramafrenParser;
