import { describe, expect, it } from "vitest";
import { DEFAULT_API_URL, DEFAULT_SITE_URL, origin, siteConfig } from "@/lib/origins.mjs";

describe("site config", () => {
  it("defaults to learn.asklog.ai and its api, with the api's data", () => {
    expect(siteConfig({})).toEqual({ siteUrl: DEFAULT_SITE_URL, apiUrl: DEFAULT_API_URL, sampleData: false });
    expect(siteConfig({ apiUrl: " ", sampleData: "1" })).toEqual({
      siteUrl: "https://learn.asklog.ai",
      apiUrl: "https://learn-api.asklog.ai",
      sampleData: true,
    });
  });

  it("takes https anywhere and http only on this machine", () => {
    expect(origin("https://api.example.org/", "x", "V")).toBe("https://api.example.org");
    expect(origin("http://localhost:5021", "x", "V")).toBe("http://localhost:5021");
    expect(() => origin("http://api.example.org", "x", "V")).toThrow("V must be an https URL (or http on localhost)");
    expect(() => origin("learn-api", "x", "V")).toThrow("V is not a URL");
    expect(() => origin("https://api.example.org/v1", "x", "V")).toThrow("V must be an origin");
  });

  it("rejects credentials and never repeats the value in an error", () => {
    const secret = "https://user:s3cret@api.example.org";
    expect(() => origin(secret, "x", "V")).toThrow("V must not carry a user name or password");
    for (const bad of [secret, "https://api.example.org/path?token=s3cret", "not a url s3cret"]) {
      try {
        origin(bad, "x", "V");
      } catch (error) {
        expect(String(error)).not.toContain("s3cret");
      }
    }
  });
});
