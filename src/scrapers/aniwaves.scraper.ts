import aniwavesConfig from "@configs/aniwaves.config.js";
import getHTML, { userAgent } from "@helpers/getHTML.js";
import { fetchHtml } from "@helpers/httpClient.js";
import errorinCuy from "@helpers/errorinCuy.js";
import { parse, type HTMLElement } from "node-html-parser";

const { baseUrl } = aniwavesConfig;

/**
 * The answer of one of the ajax calls of the site.
 *
 * The calls answer with json, and the answer is always the same
 * shape: a status, and the payload under "result". The payload of
 * the calls that fill a part of a page is a piece of html, not an
 * object.
 */
export interface IAniwavesAjax<T> {
  status: number;
  result: T;
  message?: string;
}

/**
 * The site, as it is asked.
 *
 * The pages of the site hold the titles, and the page of a title
 * holds its own information - but not the list of its episodes, and
 * not the servers of an episode: both are fetched with a call of
 * their own, and both are the calls the site makes when its own
 * javascript fills the page.
 *
 * So there are two kinds of fetch here: the pages, which are html,
 * and the calls, which are json.
 */
const aniwavesScraper = {
  /**
   * A page of the site, as a document.
   */
  async scrapeDOM(pathname: string, ref?: string): Promise<HTMLElement> {
    const html = await getHTML(baseUrl, pathname, ref, false);
    const document = parse(html, {
      parseNoneClosedTags: true,
    });

    return document;
  },

  /**
   * The page of a title.
   *
   * The site answers a title with a move to the page that carries its
   * own name - the number alone is not a page the site is willing to
   * serve. So the move is followed here, and the page that answers
   * is the one that is read.
   */
  async scrapeWatchPage(animeId: string): Promise<HTMLElement> {
    const url = new URL(`/watch/aniwaves-${encodeURIComponent(animeId)}`, baseUrl);

    const response = await fetchHtml(url, {
      headers: { "User-Agent": userAgent },
      redirect: "follow",
    });

    if (!response.ok) {
      errorinCuy(response.status > 399 ? response.status : 404);
    }

    const html = await response.text();

    if (!html.trim()) errorinCuy(404);

    return parse(html, {
      parseNoneClosedTags: true,
    });
  },

  /**
   * One of the calls of the site, as json.
   *
   * A call that is not there is not a failure of the whole request:
   * the caller asks for many, and one of them being absent is normal.
   * So a call that fails answers with nothing at all.
   */
  async scrapeAjax<T>(
    pathname: string,
    query?: Record<string, string>,
  ): Promise<IAniwavesAjax<T> | null> {
    const url = new URL(pathname, baseUrl);

    for (const [key, value] of Object.entries(query ?? {})) {
      url.searchParams.set(key, value);
    }

    try {
      const text = await getHTML(url.toString(), "", baseUrl, false);

      return JSON.parse(text) as IAniwavesAjax<T>;
    } catch {
      return null;
    }
  },

  /**
   * The episodes of a title.
   *
   * The call is "/ajax/episode/list/<id>", and it answers with a
   * piece of html: the list of the episodes, each one an anchor that
   * carries its number, its date and its name.
   */
  async scrapeEpisodeList(animeId: string): Promise<HTMLElement | null> {
    const answer = await aniwavesScraper.scrapeAjax<string>(
      `/ajax/episode/list/${encodeURIComponent(animeId)}`,
    );

    if (!answer?.result) return null;

    return parse(answer.result, {
      parseNoneClosedTags: true,
    });
  },

  /**
   * The servers of one episode.
   *
   * The call is "/ajax/server/list", and it takes the number of the
   * title and the number of the episode. It answers with a piece of
   * html: the servers, grouped by the kind of their language.
   */
  async scrapeServerList(
    animeId: string,
    episodeNumber: string,
  ): Promise<HTMLElement | null> {
    const answer = await aniwavesScraper.scrapeAjax<string>("/ajax/server/list", {
      servers: animeId,
      eps: episodeNumber,
    });

    if (!answer?.result) return null;

    return parse(answer.result, {
      parseNoneClosedTags: true,
    });
  },

  /**
   * The playlist of one episode.
   *
   * The site hands out the address of a player page, and that page is
   * where the episode plays - but the page does not carry the
   * playlist, it asks a call of its own for it. So the page is read
   * for the id it holds, and that id is asked about.
   *
   * The address of the page lives for a short while only, so this is
   * done when the episode is wanted, and not when it is stored.
   *
   * @param pageUrl the address of the player page
   * @returns the address of the playlist, or null
   */
  async resolveStreamUrl(pageUrl: string): Promise<string | null> {
    const raw = String(pageUrl ?? "").trim();

    if (!raw) return null;

    let page: HTMLElement;

    try {
      const response = await fetchHtml(raw, {
        headers: { "User-Agent": userAgent, Referer: `${baseUrl}/` },
        redirect: "follow",
      });

      if (!response.ok) return null;

      page = parse(await response.text(), { parseNoneClosedTags: true });
    } catch {
      return null;
    }

    // The page holds the id of the episode in the element the player
    // is built on.
    const id =
      page.querySelector("#screen")?.getAttribute("data-id") ??
      page.querySelector("[data-id]")?.getAttribute("data-id") ??
      null;

    if (!id) return null;

    // The call sits next to the page, so its address is relative to
    // the page itself.
    const call = new URL(
      `getSources?id=${encodeURIComponent(id)}`,
      raw,
    );

    try {
      const response = await fetchHtml(call, {
        headers: {
          "User-Agent": userAgent,
          Accept: "application/json",
          Referer: `${baseUrl}/`,
        },
      });

      if (!response.ok) return null;

      const answer = (await response.json()) as { sources?: string };

      const sources = answer?.sources;

      return typeof sources === "string" && sources.trim() ? sources.trim() : null;
    } catch {
      return null;
    }
  },

  /**
   * The address of the file behind one server.
   *
   * The call is "/ajax/sources", and it takes the token of the
   * server. It answers with the address of the file, which the site
   * writes for a short while only - so it is asked for when it is
   * needed, and not before.
   */
  async scrapeSourceUrl(linkId: string): Promise<string | null> {
    const answer = await aniwavesScraper.scrapeAjax<{ url?: string }>(
      "/ajax/sources",
      {
        id: linkId,
        asi: "0",
        autoPlay: "0",
      },
    );

    const url = answer?.result?.url;

    return typeof url === "string" && url.trim() ? url.trim() : null;
  },
};

export default aniwavesScraper;
