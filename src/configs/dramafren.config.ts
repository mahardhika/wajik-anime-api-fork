/**
 * DramaFren: the short chinese dramas.
 *
 * The site is a wordpress, and the dramas themselves live in a plugin
 * of their own. The pages are read as pages; the episodes and their
 * videos come from one question to the site itself.
 *
 *   catalog   `/?msdb_catalog=1&msdb_page=N`   the dramas of the list
 *   drama     `/?msdb_book=<id>&msdb_lang=en`  one drama and its episodes
 *   playlist  POST /wp-admin/admin-ajax.php    the episodes and the
 *              action=msdb_playlist&book=<id>  addresses of the videos
 *
 * The video is a file of its own - an mp4 of the site - so it is
 * played as it is, and nothing of it is kept.
 */

const dramafrenConfig: IAnimeConfig = {
  baseUrl: "https://v2.dramafren.org/",
};

export default dramafrenConfig;

/** Where the site itself lives - the address of a drama is on it. */
export const dramafrenSite = "https://v2.dramafren.org";

/** Where the questions about the episodes are asked. */
export const dramafrenAjax = "https://v2.dramafren.org/wp-admin/admin-ajax.php";
