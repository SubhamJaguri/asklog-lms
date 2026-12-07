import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { router } from "./helpers/navigation";

// `pnpm check` runs every package's tests at once; the 1s default is too
// tight for a findBy under that load.
configure({ asyncUtilTimeout: 5_000 });

vi.mock("next/navigation", () => import("./helpers/navigation"));

// next/font is compiled by Next; outside it a font is only its class names.
vi.mock("next/font/local", () => ({ default: () => ({ className: "font", variable: "font" }) }));

afterEach(() => {
  cleanup();
  router.replace.mockClear();
  router.push.mockClear();
});
