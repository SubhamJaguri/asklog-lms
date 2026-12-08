import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignIn } from "@/app/sign-in/SignIn";

const magicLink = vi.fn();
const social = vi.fn();
const methods = vi.fn();

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    useSession: () => ({ status: "signed-out" }),
    signInMethods: () => methods(),
    authClient: { signIn: { magicLink: (...args: unknown[]) => magicLink(...args), social: (...args: unknown[]) => social(...args) } },
  };
});

beforeEach(() => {
  window.history.replaceState(null, "", "/sign-in?next=%2Fcourses%2Fpostgres");
  magicLink.mockReset();
  social.mockReset();
  methods.mockReset().mockResolvedValue(known({ github: true, google: true, email: true }));
});

function known(on: { github: boolean; google: boolean; email: boolean }) {
  return { status: "known", methods: on };
}

async function sendTo(address: string) {
  await userEvent.type(await screen.findByLabelText("Email"), address);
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
    await userEvent.click(await screen.findByRole("button", { name: "Continue with GitHub" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Could not reach asklog learn/);
    expect(screen.getByRole("button", { name: "Continue with GitHub" }).hasAttribute("disabled")).toBe(false);
  });

  it("moves focus to the confirmation, and back to the field", async () => {
    magicLink.mockResolvedValueOnce({ data: { status: true }, error: null });
    render(<SignIn />);
    await screen.findByLabelText("Email");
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

  it("shows a real section of the catalog as its example, at its own start", async () => {
    methods.mockResolvedValue(known({ github: true, google: true, email: true }));
    render(<SignIn />);
    await screen.findByLabelText("Email");
    const example = screen.getByRole("figure");
    expect(example.textContent).toContain("Is pg_notify scalable? Triggers, a change table and sharding");
    expect(example.textContent).toContain("2:50:31");
    expect(screen.queryByText(/Why serverless runs Postgres out of connections/)).toBeNull();
  });

  it("offers only the ways of signing in the api has on", async () => {
    methods.mockResolvedValue(known({ github: false, google: false, email: true }));
    render(<SignIn />);
    await screen.findByLabelText("Email");
    expect(screen.queryByRole("button", { name: "Continue with GitHub" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    expect(screen.queryByText("or")).toBeNull();
  });

  it("says sign-in is not open when the api has every way off", async () => {
    methods.mockResolvedValue(known({ github: false, google: false, email: false }));
    render(<SignIn />);
    await screen.findByRole("heading", { name: "Sign-in is not open yet" });
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue with GitHub" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to where you were" }).getAttribute("href")).toBe("/courses/postgres");
  });

  it("offers every way when the api answers without saying which are on", async () => {
    methods.mockResolvedValue({ status: "unknown" });
    render(<SignIn />);
    await screen.findByRole("button", { name: "Continue with GitHub" });
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    expect(screen.getByLabelText("Email")).toBeTruthy();
  });

  it("says sign-in cannot be reached, and tries again", async () => {
    methods.mockResolvedValueOnce({ status: "unreachable" });
    render(<SignIn />);
    await screen.findByRole("heading", { name: "Can't reach sign-in right now" });
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue with GitHub" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "Continue with GitHub" });
    expect(methods).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Sign in to asklog learn" }));
    expect(screen.queryByRole("heading", { name: "Can't reach sign-in right now" })).toBeNull();
  });

  it("keeps focus on the panel when trying again fails again", async () => {
    methods.mockResolvedValue({ status: "unreachable" });
    render(<SignIn />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "Try again" });
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Can't reach sign-in right now" }));
  });
});
