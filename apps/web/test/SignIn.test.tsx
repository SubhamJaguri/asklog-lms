import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignIn } from "@/app/sign-in/SignIn";

const magicLink = vi.fn();
const social = vi.fn();

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    useSession: () => ({ status: "signed-out" }),
    authClient: { signIn: { magicLink: (...args: unknown[]) => magicLink(...args), social: (...args: unknown[]) => social(...args) } },
  };
});

beforeEach(() => {
  window.history.replaceState(null, "", "/sign-in?next=%2Fcourses%2Fpostgres");
  magicLink.mockReset();
  social.mockReset();
});

async function sendTo(address: string) {
  await userEvent.type(screen.getByLabelText("Email"), address);
  await userEvent.click(screen.getByRole("button", { name: "Email me a sign-in link" }));
}

describe("SignIn", () => {
  it("recovers when the email request never gets an answer", async () => {
    magicLink.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<SignIn />);
    await sendTo("learner@example.com");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Could not reach asklog learn/);
    expect(screen.getByRole("button", { name: "Email me a sign-in link" }).hasAttribute("disabled")).toBe(false);
  });

  it("recovers when the provider request never gets an answer", async () => {
    social.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<SignIn />);
    await userEvent.click(screen.getByRole("button", { name: "Continue with GitHub" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Could not reach asklog learn/);
    expect(screen.getByRole("button", { name: "Continue with GitHub" }).hasAttribute("disabled")).toBe(false);
  });

  it("moves focus to the confirmation, and back to the field", async () => {
    magicLink.mockResolvedValueOnce({ data: { status: true }, error: null });
    render(<SignIn />);
    expect(document.activeElement).toBe(document.body);
    await sendTo("learner@example.com");
    const heading = await screen.findByRole("heading", { name: "Check your email" });
    expect(document.activeElement).toBe(heading);

    await userEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Email"));
  });

  it("ignores a resend that finishes after the learner chose a different email", async () => {
    magicLink.mockResolvedValueOnce({ data: { status: true }, error: null });
    let finishResend: (value: unknown) => void = () => undefined;
    magicLink.mockReturnValueOnce(new Promise((resolve) => (finishResend = resolve)));
    render(<SignIn />);
    await sendTo("old@example.com");
    await screen.findByRole("heading", { name: "Check your email" });

    await userEvent.click(screen.getByRole("button", { name: "Send it again" }));
    await userEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    const field = screen.getByLabelText("Email");
    expect(document.activeElement).toBe(field);

    finishResend({ data: { status: true }, error: null });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("heading", { name: "Check your email" })).toBeNull();
    expect(document.activeElement).toBe(field);
    expect(screen.getByRole("button", { name: "Email me a sign-in link" }).hasAttribute("disabled")).toBe(false);
  });
});
