import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ServerError from "@/app/500/page";
import PageError from "@/app/error";
import { metadata as rootMetadata } from "@/app/layout";
import NotFound, { metadata as notFoundMetadata } from "@/app/not-found";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

describe("search engines", () => {
  it("names the site and its canonical address", () => {
    expect(String(rootMetadata.metadataBase)).toBe("https://learn.asklog.ai/");
    expect(rootMetadata.openGraph).toMatchObject({ siteName: "asklog learn", type: "website", url: "/" });
    expect(rootMetadata.description).toMatch(/exact minute/);
  });

  it("keeps error pages out of the index", () => {
    expect(notFoundMetadata.robots).toEqual({ index: false, follow: true });
  });

  it("lists the home and topics pages, and points robots at the sitemap", () => {
    expect(sitemap().map((e) => e.url)).toEqual(["https://learn.asklog.ai/", "https://learn.asklog.ai/topics"]);
    expect(robots().sitemap).toBe("https://learn.asklog.ai/sitemap.xml");
  });
});

describe("status pages", () => {
  it("offers search and home on a missing page", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "Nothing at this link" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Search any topic" }).getAttribute("href")).toBe("/search");
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/");
  });

  it("owns a server error", () => {
    render(<ServerError />);
    expect(screen.getByRole("heading", { name: "Something went wrong on our side" })).toBeTruthy();
  });

  it("lets a broken page try again", async () => {
    const reset = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<PageError error={new Error("boom")} reset={reset} />);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledOnce();
  });
});
