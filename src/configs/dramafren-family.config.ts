/**
 * The three sisters of DramaFren.
 *
 * `dramawave`, `dramabox` and `goodshort` are the same application -
 * a php `index.php` behind a Turnstile gate - with three shapes of
 * their own:
 *
 *   listing   index.php?page=home&p_hist=N   (dramawave: index.php?hp=N)
 *   search    index.php?page=search_result&q=<kata>&lang=en
 *   detail    index.php?page=detail&id=<id>&lang=en
 *   watch     index.php?page=watch&id=<id>&ep=<n>&lang=en
 *   video     index.php?action=<action>&id=<id>&...
 *
 * The gate is an interactive Turnstile, so the pages are read with the
 * cookie a real browser earned (`DRAMAFREN_CLEARANCE`) and with the
 * visitor that earned it (`DRAMAFREN_USER_AGENT`). The cookie belongs
 * to the domain `.dramafren.org`, so one cookie serves the three.
 */

export interface DramafrenFamilySite {
  /** The name the source goes by. */
  id: string;
  /** The host the questions are asked to. */
  baseUrl: string;
  /** The hosts that answer the same question without the gate. */
  cdnHosts: string[];
  /** The parameter that walks the pages of the listing. */
  pageParam: string;
  /** The path of the listing. */
  listPath: (page: number) => string;
  /** The path of a search. */
  searchPath: (query: string) => string;
  /** The path of one drama. */
  detailPath: (id: string) => string;
  /** The path of one episode. */
  watchPath: (id: string, episode: number) => string;
  /** The question that answers with the video of an episode. */
  videoPath: (id: string, episode: number, extra: string) => string;
  /** The action of that question. */
  videoAction: string;
  /** The parameter that names the episode in that question. */
  episodeParam: string;
  /** Are the episodes counted from zero? */
  zeroBased: boolean;
  /** The language the pages are asked in. */
  lang: string;
}

const UA_FALLBACK =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

/** The cookie the gate left behind, and the visitor it belongs to. */
export const dramafrenClearance = process.env.DRAMAFREN_CLEARANCE?.trim() || "";
export const dramafrenUserAgent =
  process.env.DRAMAFREN_USER_AGENT?.trim() || UA_FALLBACK;

/** The headers every question carries. */
export function dramafrenHeaders(json = false): Record<string, string> {
  const headers: Record<string, string> = {
    "User-Agent": dramafrenUserAgent,
    Accept: json
      ? "application/json, text/plain, */*"
      : "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "X-Requested-With": json ? "XMLHttpRequest" : "",
  };

  if (dramafrenClearance) headers.Cookie = `cf_clearance=${dramafrenClearance}`;
  if (!json) headers.Referer = "https://dramawave.dramafren.org/";

  return Object.fromEntries(Object.entries(headers).filter(([, v]) => v));
}

export const dramawave: DramafrenFamilySite = {
  id: "dramawave",
  baseUrl: "https://dramawave.dramafren.org/",
  cdnHosts: [
    "https://cdn-dramawave.dramafren.org/",
    "https://cdn-dramawavev2.dramafren.org/",
    "https://cdn-dramawavev3.dramafren.org/",
  ],
  pageParam: "hp",
  listPath: (page) => `index.php?hp=${Math.max(1, page)}`,
  searchPath: (query) => `index.php?q=${encodeURIComponent(query)}&lang=en-US`,
  detailPath: (id) => `index.php?page=detail&id=${encodeURIComponent(id)}&lang=en-US`,
  watchPath: (id, episode) =>
    `index.php?page=watch&id=${encodeURIComponent(id)}&ep=${episode}&lang=en-US`,
  videoPath: (id, episode, extra) =>
    `index.php?action=watch_source&id=${encodeURIComponent(id)}&ep=${episode}&server=${extra || 1}&lang=en-US`,
  videoAction: "watch_source",
  episodeParam: "ep",
  zeroBased: false,
  lang: "en-US",
};

export const dramabox: DramafrenFamilySite = {
  id: "dramabox",
  baseUrl: "https://dramabox.dramafren.org/",
  cdnHosts: [
    "https://cdn-dramabox.dramafren.org/",
    "https://cdn-dramaboxv2.dramafren.org/",
    "https://cdn-dramaboxv3.dramafren.org/",
  ],
  pageParam: "p_hist",
  listPath: (page) => `index.php?page=home&p_hist=${Math.max(1, page)}&lang=en`,
  searchPath: (query) =>
    `index.php?page=search_result&q=${encodeURIComponent(query)}&lang=en`,
  detailPath: (id) => `index.php?page=detail&id=${encodeURIComponent(id)}&lang=en`,
  watchPath: (id, episode) =>
    `index.php?page=watch&id=${encodeURIComponent(id)}&ep=${episode}&lang=en`,
  videoPath: (id, episode, extra) =>
    `index.php?action=get_video&id=${encodeURIComponent(id)}&ep=${episode}&lang=en&sv=${extra || 1}`,
  videoAction: "get_video",
  episodeParam: "ep",
  zeroBased: false,
  lang: "en",
};

export const goodshort: DramafrenFamilySite = {
  id: "goodshort",
  baseUrl: "https://goodshort.dramafren.org/",
  cdnHosts: [
    "https://cdn-goodshort.dramafren.org/",
    "https://cdn-goodshortv2.dramafren.org/",
    "https://cdn-goodshortv3.dramafren.org/",
  ],
  pageParam: "p_hist",
  listPath: (page) => `index.php?page=home&p_hist=${Math.max(1, page)}&lang=en`,
  searchPath: (query) =>
    `index.php?page=search_result&q=${encodeURIComponent(query)}&lang=en`,
  detailPath: (id) => `index.php?page=detail&id=${encodeURIComponent(id)}&lang=en`,
  watchPath: (id, episode) =>
    `index.php?page=watch&id=${encodeURIComponent(id)}&ep=${episode}&lang=en`,
  // The episodes of this one are counted from zero, and the video is
  // asked for by the id of the chapter, which the watch page carries.
  videoPath: (id, _episode, extra) =>
    `index.php?action=get_video_url&id=${encodeURIComponent(id)}&chap_id=${extra}&sv=1&lang=en`,
  videoAction: "get_video_url",
  episodeParam: "chap_id",
  zeroBased: true,
  lang: "en",
};

export const dramafrenFamily: Record<string, DramafrenFamilySite> = {
  dramawave,
  dramabox,
  goodshort,
};

/**
 * The site of a name.
 *
 * @param id The name of the source.
 * @returns {DramafrenFamilySite}
 */
export function familySite(id: string): DramafrenFamilySite {
  const site = dramafrenFamily[id];

  if (!site) throw new Error(`unknown dramafren site: ${id}`);

  return site;
}
