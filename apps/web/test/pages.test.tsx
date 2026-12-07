import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Home } from "@/components/Home";
import { Search } from "@/components/Search";
import { Topic } from "@/components/Topic";
import { api } from "@/lib/api";
import { router } from "./helpers/navigation";

function at(url: string) {
  window.history.replaceState(null, "", url);
}

afterEach(() => {
  vi.restoreAllMocks();
  at("/");
});

describe("Home", () => {
  it("offers the course in progress, courses and topics", async () => {
    render(<Home />);
    expect(await screen.findByText("Continue your course")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Resume lesson/ }).getAttribute("href")).toBe(
      "/learn?course=postgres-in-production&lesson=lesson-6",
    );
    expect(screen.getByRole("heading", { name: "Courses" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Databases" }).getAttribute("href")).toBe("/topics#databases");
  });

  it("starts a first visit somewhere when no course is under way", async () => {
    vi.spyOn(api, "progress").mockResolvedValue([]);
    render(<Home />);
    expect(await screen.findByText("New here? Pick a course, or just search.")).toBeTruthy();
  });
});

describe("Search", () => {
  it("shows ranked sections for the query", async () => {
    at("/search?q=postgres+connections");
    render(<Search />);
    const results = await screen.findAllByRole("article");
    expect(results.length).toBe(5);
    const first = within(results[0]!).getByRole("link", { name: /^Why serverless runs Postgres out of connections/ });
    // Until the player ships, a section plays on YouTube from its start, in a new tab.
    expect(first.getAttribute("href")).toBe("https://www.youtube.com/watch?v=pBhwsd6CHpM&t=8070s");
    expect(first.getAttribute("target")).toBe("_blank");
    expect(first.textContent).toContain("(opens in a new tab)");
    expect(screen.getByRole("button", { name: /more sections/ })).toBeTruthy();
  });

  it("changes a filter in the address, so the result can be shared", async () => {
    at("/search?q=postgres");
    render(<Search />);
    await screen.findAllByRole("article");
    const levels = screen.getAllByRole("group").find((g) => g.getAttribute("aria-labelledby") === "level-label")!;
    await userEvent.click(within(levels).getByRole("button", { name: "Advanced" }));
    expect(router.replace).toHaveBeenCalledWith("/search?q=postgres&level=advanced", { scroll: false });
  });

  it("says when nothing matches", async () => {
    at("/search?q=terraform+drift");
    render(<Search />);
    expect(await screen.findByText("No stream covers “terraform drift” yet")).toBeTruthy();
  });

  it("owns a failed search and offers a retry", async () => {
    at("/search?q=postgres");
    const search = vi.spyOn(api, "search").mockRejectedValueOnce(new Error("down"));
    render(<Search />);
    expect(await screen.findByText("Search did not answer")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findAllByRole("article")).not.toHaveLength(0);
    expect(search).toHaveBeenCalledTimes(2);
  });
});

describe("Topic", () => {
  it("lines the topic up in order and marks what is watched", async () => {
    at("/topic?slug=postgres");
    render(<Topic />);
    expect(await screen.findByRole("heading", { level: 1, name: "Postgres" })).toBeTruthy();
    expect(screen.getAllByText("Watched")).toHaveLength(2);
    expect(screen.getByText("Up next")).toBeTruthy();
    expect(screen.getByRole("heading", { name: /^All \d+ sections$/ })).toBeTruthy();
  });

  it("says when there is no such topic", async () => {
    at("/topic?slug=nope");
    render(<Topic />);
    expect(await screen.findByText("No topic here")).toBeTruthy();
  });
});
