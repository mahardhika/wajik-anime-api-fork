import anoboyConfig from "@configs/anoboy.config.js";
import getHTML from "@helpers/getHTML.js";

const { baseUrl } = anoboyConfig;

/**
 * The site's own api, the one the WordPress install exposes.
 *
 * It answers with json, and it is worth using rather than the html:
 * the html of a listing holds the titles and the day a post went up,
 * but not the date. The api holds the date, and it can answer for a
 * whole series at once - where the html would need one page per
 * episode to learn the same thing.
 *
 * So the catalogue is read from here, and the html is read only for
 * the media links, which the api does not carry.
 */

const WP_BASE = `${baseUrl}/wp-json/wp/v2`;

const anoboyWpScraper = {
  /**
   * The categories: the series, and the genres.
   */
  async scrapeCategories(page = 1, perPage = 100): Promise<WpCategory[]> {
    const url =
      `${WP_BASE}/categories?per_page=${perPage}&page=${page}` +
      `&_fields=id,slug,name,count,parent,description`;

    return anoboyWpScraper.request<WpCategory[]>(url);
  },

  /**
   * The categories with these ids.
   *
   * The site has thousands of categories and the api answers with a
   * hundred at a time, so the ones that matter are asked for by id -
   * a single request names all of them.
   */
  async scrapeCategoriesByIds(ids: number[]): Promise<WpCategory[]> {
    if (!ids.length) return [];

    const url =
      `${WP_BASE}/categories?include=${ids.join(",")}&per_page=100` +
      `&_fields=id,slug,name,count,parent,description`;

    return anoboyWpScraper.request<WpCategory[]>(url);
  },

  /**
   * The posts of a category, newest first.
   */
  async scrapeCategoryPosts(categoryId: number, perPage = 20): Promise<WpPost[]> {
    const url =
      `${WP_BASE}/posts?categories=${categoryId}&per_page=${perPage}` +
      `&orderby=date&order=desc&_fields=id,date,slug,link,title,categories`;

    return anoboyWpScraper.request<WpPost[]>(url);
  },

  /**
   * The newest posts of the whole site.
   */
  async scrapeRecentPosts(perPage = 100): Promise<WpPost[]> {
    const url =
      `${WP_BASE}/posts?per_page=${perPage}&orderby=date&order=desc` +
      `&_fields=id,date,slug,link,title,categories`;

    return anoboyWpScraper.request<WpPost[]>(url);
  },

  /**
   * One post, by its slug.
   */
  async scrapePostBySlug(slug: string): Promise<WpPost | null> {
    const url = `${WP_BASE}/posts?slug=${encodeURIComponent(slug)}&_fields=id,date,slug,link,title,categories`;

    const posts = await anoboyWpScraper.request<WpPost[]>(url);

    return posts[0] ?? null;
  },

  /**
   * The search of the site itself.
   *
   * The page the site shows for a search is filled by the browser, so
   * the html carries no result - only a title. The api of the install
   * answers the same question as json, and that is what is asked here.
   */
  async scrapeSearch(query: string, perPage = 20): Promise<WpSearchHit[]> {
    const url = `${WP_BASE}/search?search=${encodeURIComponent(query)}&per_page=${perPage}&_fields=id,title,url`;

    return anoboyWpScraper.request<WpSearchHit[]>(url);
  },

  /**
   * The json of a url, or an empty list when it is not there.
   *
   * The api answers with an error page when a list is empty, and a
   * page that is not json is not worth reporting as a failure of the
   * whole request - the caller asks for many, and one of them being
   * absent is normal.
   */
  async request<T>(url: string): Promise<T> {
    try {
      const html = await getHTML(url, "", undefined, false);
      const parsed = JSON.parse(html);

      return parsed as T;
    } catch {
      return [] as unknown as T;
    }
  },
};

export interface WpCategory {
  id: number;
  slug: string;
  name: string;
  count: number;
  parent: number;
  /** The text the site writes about the series. */
  description?: string;
}

export interface WpSearchHit {
  id: number;
  /** The api answers a string here; the post endpoints answer an object. */
  title: string | { rendered: string };
  url: string;
}

export interface WpPost {
  id: number;
  date: string;
  slug: string;
  link: string;
  title: { rendered: string };
  categories: number[];
}

export default anoboyWpScraper;
