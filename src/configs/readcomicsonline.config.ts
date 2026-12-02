/**
 * The site of the western comics.
 *
 * The pages are behind a wall that checks the visitor: a plain request
 * is met with a challenge page instead of the comic. The wall is let
 * through once, in a real browser, and what it leaves behind is a
 * cookie. That cookie is what the requests carry afterwards, and the
 * address that earned it is the address the requests must leave from.
 *
 * So the scraper does not go through the proxy: the cookie belongs to
 * this house, and the house is the address the wall knows.
 *
 * The pictures are on a cdn of their own, and that one does not keep
 * a door: the addresses of the pictures are enough for the reader.
 */

const readComicsOnlineConfig: IAnimeConfig = {
  baseUrl: "https://readcomicsonline.ru/",
};

export default readComicsOnlineConfig;

/** Where the site itself lives - the address of a comic is on it. */
export const readComicsOnlineSite = "https://readcomicsonline.ru";

/** Where the pictures live. */
export const readComicsOnlineCdn = "https://cdn.readcomicsonline.ru";

/**
 * The cookie the wall leaves behind, and the visitor it belongs to.
 *
 * Both come from the environment: they are short lived, and a script
 * on this machine refreshes them.
 */
export const readComicsOnlineClearance = process.env.RCO_CLEARANCE?.trim() || "";

/** The visitor the cookie was given to - a different one is not let in. */
export const readComicsOnlineUserAgent =
  process.env.RCO_USER_AGENT?.trim() ||
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
