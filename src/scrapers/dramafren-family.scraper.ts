/**
 * Reading the three sisters of DramaFren.
 *
 * The pages are read as pages: the listing is a page of cards, a
 * drama is a page with the links of its episodes, and the video of an
 * episode is one question to the site itself.
 */

import { parse, type HTMLElement } from "node-html-parser";
import { fetchWithCurl } from "@helpers/httpClient.js";
import {
  dramafrenHeaders,
  familySite,
  type DramafrenFamilySite,
} from "@configs/dramafren-family.config.js";
import type {
  IFamilyDrama,
  IFamilyEpisode,
  IFamilyVideo,
} from "@interfaces/dramafren-family.interface.js";

/**
 * One page of a site, or one answer of its own questions.
 *
 * The pages are asked to the site itself; the questions about the
 * video may also be asked to the cdn hosts, which answer without the
 * gate.
 */
async function ask(
  site: DramafrenFamilySite,
  pathname: string,
  json = false,
  withCdn = false,
): Promise<{ ok: boolean; status: number; text: string }> {
  const hosts = withCdn ? [site.baseUrl, ...site.cdnHosts] : [site.baseUrl];

  let last = { ok: false, status: 0, text: "" };

  for (const host of hosts) {
    const url = new URL(pathname, host);

    // The question is asked with curl: the gate of the site lets one
    // client in and not another from the very same address - the
    // cookie it left behind belongs to the client that earned it.
    //
    // And it is asked without a proxy: the cookie belongs to the
    // address that earned it, and a proxy leaves from another one.
    const answer = await fetchWithCurl(url, {
      headers: dramafrenHeaders(json),
      proxy: "",
    });

    last = { ok: answer.ok, status: answer.status, text: answer.body };

    // A host that answers is the host for this question.
    if (answer.ok && answer.body.trim()) return last;
  }

  return last;
}

const scraper = {
  /** A page of the site, as a tree. */
  async page(site: DramafrenFamilySite, pathname: string): Promise<HTMLElement> {
    const answer = await ask(site, pathname);

    if (!answer.ok || !answer.text.trim()) {
      throw new Error(`page ${pathname} answered ${answer.status}`);
    }

    return parse(answer.text);
  },

  /** One answer of the site itself, as json. */
  async json(site: DramafrenFamilySite, pathname: string): Promise<any> {
    // The cdn hosts answer the question about the video without the
    // gate, so they are asked as well.
    const answer = await ask(site, pathname, true, true);

    if (!answer.ok) throw new Error(`question ${pathname} answered ${answer.status}`);

    try {
      return JSON.parse(answer.text);
    } catch {
      throw new Error(`question ${pathname} answered something that is not json`);
    }
  },

  /** The dramas of one page of the listing. */
  async listing(siteId: string, page: number): Promise<IFamilyDrama[]> {
    const site = familySite(siteId);
    const root = await scraper.page(site, site.listPath(page));

    return parseCards(root, site);
  },

  /** The dramas a search answers with. */
  async search(siteId: string, query: string): Promise<IFamilyDrama[]> {
    const site = familySite(siteId);
    const root = await scraper.page(site, site.searchPath(query));

    return parseCards(root, site);
  },

  /** One drama, with the episodes it has. */
  async drama(siteId: string, id: string): Promise<IFamilyDrama> {
    const site = familySite(siteId);
    const root = await scraper.page(site, site.detailPath(id));
    const card = parseCards(root, site).find((drama) => drama.id === id) ?? {
      id,
      title: id,
      poster: null,
      episodeCount: null,
      url: new URL(site.detailPath(id), site.baseUrl).toString(),
    };

    // The card of the listing is not on the page of the drama, so the
    // name is read from the page itself. The title of the page carries
    // the name of the drama and what the site says beside it ("- Full
    // Episodes Free | GoodShort Player"), and only the name is kept.
    const rawTitle =
      root.querySelector("h1")?.text ||
      root.querySelector('meta[property="og:title"]')?.getAttribute("content") ||
      root.querySelector("title")?.text ||
      "";

    const head =
      String(rawTitle)
        .replace(/\s+/g, " ")
        .split(/\s+[-|]\s+(?:Full Episodes|Watch|GoodShort|Dramabox|Dramawave)/i)[0] ?? "";

    const cleaned = (head.split(" | ")[0] ?? head).trim();

    const title = card.title && card.title !== id ? card.title : cleaned || id;

    const poster =
      card.poster ??
      root.querySelector('meta[property="og:image"]')?.getAttribute("content") ??
      null;

    // The episodes are the links of the watch page of the drama.
    const episodes = parseEpisodes(root, site, id);

    return { ...card, title, poster, episodes };
  },

  /** The video of one episode. */
  async video(siteId: string, id: string, episode: number): Promise<IFamilyVideo> {
    const site = familySite(siteId);

    if (site.zeroBased) {
      // This one asks for the chapter of the episode, and the chapters
      // are named in the page of the episode.
      const root = await scraper.page(site, site.watchPath(id, episode));
      const chapters = readVar(root, "chapterIds") ?? [];
      const chapter = chapters[episode];

      if (!chapter) throw new Error(`episode ${episode} has no chapter`);

      const answer = await scraper.json(site, site.videoPath(id, episode, chapter));

      return {
        url: answer?.video_url ?? null,
        qualities: (answer?.qualities ?? []).map((quality: any) => ({
          quality: String(quality?.quality ?? ""),
          url: String(quality?.url ?? ""),
        })),
        type: "hls",
      };
    }

    const answer = await scraper.json(site, site.videoPath(id, episode, "1"));

    // The three answer in three shapes; the address is the one thing
    // they have in common.
    const url =
      answer?.data?.url ??
      answer?.videoUrl ??
      answer?.video_url ??
      answer?.data?.video_url ??
      null;

    const qualities = (
      answer?.data?.quality_options ??
      answer?.qualities ??
      []
    ).map((quality: any) => ({
      quality: String(quality?.label ?? quality?.quality ?? ""),
      url: String(quality?.url ?? ""),
    }));

    return {
      url: url ? String(url) : null,
      qualities,
      type: /\.m3u8(\?|$)/i.test(String(url ?? "")) ? "hls" : "mp4",
    };
  },
};

/** The cards of a listing: the links that open a drama. */
function parseCards(root: HTMLElement, site: DramafrenFamilySite): IFamilyDrama[] {
  const seen = new Set<string>();
  const dramas: IFamilyDrama[] = [];

  for (const link of root.querySelectorAll('a[href*="page=detail"]')) {
    const href = link.getAttribute("href") ?? "";
    const id = new URLSearchParams(href.split("?")[1] ?? "").get("id");

    if (!id || seen.has(id)) continue;
    seen.add(id);

    const title = (link.text || link.getAttribute("title") || "").trim();
    const image = link.querySelector("img")?.getAttribute("src") ?? null;

    dramas.push({
      id,
      title: title || id,
      poster: image,
      episodeCount: null,
      url: new URL(href.replace(/&amp;/g, "&"), site.baseUrl).toString(),
    });
  }

  return dramas;
}

/** The episodes of a drama: the links that open an episode. */
function parseEpisodes(
  root: HTMLElement,
  site: DramafrenFamilySite,
  id: string,
): IFamilyEpisode[] {
  const numbers = new Set<number>();
  const names = new Map<number, string>();

  for (const link of root.querySelectorAll('a[href*="page=watch"]')) {
    const href = link.getAttribute("href") ?? "";
    const params = new URLSearchParams(href.split("?")[1] ?? "");

    if (params.get("id") !== id) continue;

    const episode = Number(params.get("ep"));

    if (!Number.isFinite(episode)) continue;

    numbers.add(episode);
    const text = (link.text || "").trim();
    if (text) names.set(episode, text);
  }

  // The page of an episode names them all, even when the links do not.
  const total = Number(readVar(root, "totalEp") ?? "");

  if (Number.isFinite(total) && total > 0) {
    for (let index = 0; index < total; index += 1) {
      numbers.add(site.zeroBased ? index : index + 1);
    }
  }

  const first = site.zeroBased ? 0 : 1;
  const last = numbers.size ? Math.max(...numbers) : first;

  return Array.from({ length: last - first + 1 }, (_, index) => {
    const number = first + index;

    return {
      number: site.zeroBased ? number + 1 : number,
      // The address the player is given is the one of the site, and
      // the number of the episode travels with it.
      id: String(number),
      name: names.get(number) ?? null,
    };
  });
}

/** A `var name = ...;` of a page. */
function readVar(root: HTMLElement, name: string): any {
  const html = root.innerHTML;
  const match = html.match(new RegExp(`var\\s+${name}\\s*=\\s*([^;]+);`));

  const found = match?.[1];

  if (!found) return null;

  try {
    return JSON.parse(found.replace(/'/g, '"'));
  } catch {
    return found.trim();
  }
}

export default scraper;
