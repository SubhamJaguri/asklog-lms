// The build's addresses for the app, resolved and checked by next.config.mjs.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://learn.asklog.ai";
export const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://learn-api.asklog.ai";
/** Pages read the built-in sample data instead of the api. */
export const SAMPLE_DATA = process.env.NEXT_PUBLIC_SAMPLE_DATA === "1";

export const SITE_NAME = "asklog learn";
export const SITE_DESCRIPTION =
  "Search any topic and land on the exact minute of a live stream where it is taught. Sections, topics and courses from the asklog streams.";
