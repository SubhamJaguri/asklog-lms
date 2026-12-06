import { vi } from "vitest";

type Router = {
  replace: ReturnType<typeof vi.fn>;
  push: ReturnType<typeof vi.fn>;
};

/**
 * Stands in for the app router, which only exists inside a Next.js page. One
 * instance per test file, even when a test reloads its modules.
 */
const shared = globalThis as { testRouter?: Router };
export const router: Router = (shared.testRouter ??= {
  replace: vi.fn(),
  push: vi.fn(),
});
export const useRouter = () => router;
export const usePathname = () => window.location.pathname;
export const useSearchParams = () => new URLSearchParams(window.location.search);
