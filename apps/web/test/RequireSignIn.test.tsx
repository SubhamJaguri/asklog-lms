import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RequireSignIn } from "@/components/auth/RequireSignIn";
import type { SessionUser } from "@/lib/auth";
import { router } from "./helpers/navigation";

let user: SessionUser | null | undefined;

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  useUser: () => user,
}));

beforeEach(() => {
  window.history.replaceState(null, "", "/courses/postgres?lesson=3");
});

const page = (signedIn: SessionUser) => <p>Hello {signedIn.email}</p>;

describe("RequireSignIn", () => {
  it("waits while the session loads", () => {
    user = undefined;
    render(<RequireSignIn fallback={<p>Loading</p>}>{page}</RequireSignIn>);
    expect(screen.getByText("Loading")).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("sends a signed-out learner to sign in, returning to the same page", () => {
    user = null;
    render(<RequireSignIn intent="start-course">{page}</RequireSignIn>);
    expect(screen.queryByText(/Hello/)).toBeNull();
    expect(router.replace).toHaveBeenCalledWith(
      "/sign-in?next=%2Fcourses%2Fpostgres%3Flesson%3D3&intent=start-course",
    );
  });

  it("shows the page to a signed-in learner", () => {
    user = { id: "u1", email: "learner@example.com", name: "" } as SessionUser;
    render(<RequireSignIn>{page}</RequireSignIn>);
    expect(screen.getByText("Hello learner@example.com")).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
