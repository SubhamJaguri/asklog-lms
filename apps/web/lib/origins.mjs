// Where the site and its api live. The site is a static export, so both are
// fixed at build time; next.config.mjs checks them before anything builds.

/** The site's own address, for canonical links, Open Graph and the sitemap. */
export const DEFAULT_SITE_URL = "https://learn.asklog.ai";

/** The api, when a build names no other. */
export const DEFAULT_API_URL = "https://learn-api.asklog.ai";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * An origin from the environment, or the default when it is unset or empty.
 * It must be https, or http on this machine; anything else stops the build
 * rather than ship a site that calls the wrong place.
 *
 * @param {string | undefined} raw
 * @param {string} fallback
 * @param {string} name the variable, for the error
 * @returns {string} the origin, without a trailing slash
 */
export function origin(raw, fallback, name) {
  // Errors name the variable and the rule, never the value: it may hold a
  // token or a password, and build logs keep it.
  const value = raw?.trim() || fallback;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} is not a URL`);
  }
  if (url.username || url.password) {
    throw new Error(`${name} must not carry a user name or password`);
  }
  const local = url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
  if (url.protocol !== "https:" && !local) {
    throw new Error(`${name} must be an https URL (or http on localhost)`);
  }
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`${name} must be an origin, with no path, query or fragment`);
  }
  return url.origin;
}

/**
 * The build's addresses and whether pages read the built-in sample data
 * instead of the api (the UI-only deploy, before the api serves the catalog).
 *
 * @param {{ siteUrl?: string, apiUrl?: string, sampleData?: string }} env
 */
export function siteConfig(env) {
  return {
    siteUrl: origin(env.siteUrl, DEFAULT_SITE_URL, "NEXT_PUBLIC_SITE_URL"),
    apiUrl: origin(env.apiUrl, DEFAULT_API_URL, "NEXT_PUBLIC_API_URL"),
    sampleData: env.sampleData === "1",
  };
}
