import demaConfig from "@configs/dema.config.js";
import errorinCuy from "@helpers/errorinCuy.js";
import { fetchHtml } from "@helpers/httpClient.js";
import { userAgent } from "@helpers/getHTML.js";
import { parse, type HTMLElement } from "node-html-parser";

const { baseUrl } = demaConfig;

/**
 * How many pages are asked for at the same time.
 *
 * The site answers a page in a fraction of a second, so a handful of
 * them at a time is quick - but a handful is enough, and a flood of
 * them is not polite.
 */
const CONCURRENCY = 6;

const demaScraper = {
  /**
   * One page of the site, as a document.
   *
   * The request goes through the shared client, so a run that is
   * refused by the site can be sent out through the proxy when one is
   * named.
   */
  async scrapeDOM(pathname: string, ref?: string): Promise<HTMLElement> {
    const url = new URL(pathname, baseUrl);
    const headers: Record<string, string> = {
      "User-Agent": userAgent,
    };

    if (ref) {
      headers.Refferer = ref.startsWith("http") ? ref : new URL(ref, baseUrl).toString();
    }

    const response = await fetchHtml(url, { headers, redirect: "manual" });

    if (!response.ok) {
      response.status > 399 ? errorinCuy(response.status) : errorinCuy(404);
    }

    const html = await response.text();

    if (!html.trim()) errorinCuy(404);

    return parse(html, {
      parseNoneClosedTags: true,
    });
  },

  /**
   * Several pages, a few at a time.
   *
   * The pages come back in the order they were asked for, so a caller
   * can put them back together.
   */
  async scrapeAll(pathnames: string[]): Promise<HTMLElement[]> {
    const documents: HTMLElement[] = new Array(pathnames.length);
    let cursor = 0;

    const runners = Array.from(
      { length: Math.min(CONCURRENCY, pathnames.length) },
      async () => {
        for (;;) {
          const index = cursor;

          cursor += 1;

          if (index >= pathnames.length) return;

          documents[index] = await demaScraper.scrapeDOM(pathnames[index] as string);
        }
      }
    );

    await Promise.all(runners);

    return documents;
  },
};

export default demaScraper;
