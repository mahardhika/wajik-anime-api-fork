/**
 * A JSON request that goes through the shared client.
 *
 * The sources that speak JSON do not need the html reader, but they do
 * need the same egress: a source that refuses a datacenter address is
 * refused the same way whether the answer is html or json.
 */
import { fetchHtml } from "@helpers/httpClient.js";

export async function fetchJson(url: string | URL, init: RequestInit = {}): Promise<any> {
  const response = await fetchHtml(url, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error(`the answer was ${response.status}`);
  }

  return response.json();
}
