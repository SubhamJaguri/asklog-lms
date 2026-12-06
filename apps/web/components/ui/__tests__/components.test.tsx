import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilterChip } from "../Chip";
import { LessonRow } from "../LessonRow";
import { Level } from "../Level";
import { Progress } from "../Progress";
import { SegmentRibbon, SpanRibbon } from "../Ribbon";
import { SearchField } from "../SearchField";
import { streamName } from "../SectionCard";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  cleanup();
  push.mockReset();
});

describe("SegmentRibbon", () => {
  it("names every segment in words, with its state", () => {
    render(
      <SegmentRibbon
        duration={1000}
        segments={[
          { id: "a", start: 0, end: 300, title: "Plan for the day", state: "watched", href: "/s/a" },
          { id: "b", start: 300, end: 600, title: "Too many clients", state: "now", href: "/s/b" },
          { id: "c", start: 600, end: 1000, title: "Wrap-up", state: "unwatched", href: "/s/c" },
        ]}
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.getAttribute("aria-label"))).toEqual([
      "Section 1, 0:00, Plan for the day, watched",
      "Section 2, 5:00, Too many clients, playing now",
      "Section 3, 10:00, Wrap-up, not watched",
    ]);
    expect(links[1]?.getAttribute("aria-current")).toBe("true");
  });
});

describe("SpanRibbon", () => {
  it("gives the range as text", () => {
    render(<SpanRibbon duration={30083} start={8070} end={8590} />);
    expect(screen.getByText("2:14:30 - 2:23:10 of 8:21:23")).toBeTruthy();
  });
});

describe("LessonRow", () => {
  it("carries its state as words, not colour alone", () => {
    render(<LessonRow state="unavailable" title="A roles table" meta="Video no longer public" />);
    expect(screen.getByText("Unavailable")).toBeTruthy();
    expect(screen.getByText("Video no longer public")).toBeTruthy();
  });

  it("does not link an unavailable lesson", () => {
    render(<LessonRow state="unavailable" title="A roles table" href="/lessons/9" />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("tags the lesson up next", () => {
    render(<LessonRow state="next" title="Too many clients" href="/lessons/6" />);
    expect(screen.getAllByText("Up next").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Too many clients" })).toBeTruthy();
  });
});

describe("FilterChip", () => {
  it("is a toggle button", async () => {
    const onClick = vi.fn();
    render(
      <FilterChip selected onClick={onClick}>
        Intermediate
      </FilterChip>,
    );
    const button = screen.getByRole("button", { name: "Intermediate" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("Level and Progress", () => {
  it("says the level in words", () => {
    render(<Level level="advanced" showWord={false} />);
    expect(screen.getByText("Advanced")).toBeTruthy();
  });

  it("gives progress as a count", () => {
    render(<Progress done={5} total={13} />);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toBe("5 of 13 done");
  });
});

describe("SearchField", () => {
  it("goes to the search page with the query", async () => {
    render(<SearchField variant="hero" />);
    await userEvent.type(screen.getByRole("searchbox"), "postgres connections{Enter}");
    expect(push).toHaveBeenCalledWith("/search?q=postgres%20connections");
  });

  it("ignores an empty query", async () => {
    render(<SearchField variant="hero" />);
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(push).not.toHaveBeenCalled();
  });

  it("focuses on the / shortcut", async () => {
    render(<SearchField />);
    await userEvent.keyboard("/");
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
  });
});

describe("streamName", () => {
  it("drops the model suffix", () => {
    expect(streamName("Vibe coding an app like a senior engineer | GPT Astra + Opus 5.5 🔴 LIVE")).toBe(
      "Vibe coding an app like a senior engineer",
    );
  });
});
