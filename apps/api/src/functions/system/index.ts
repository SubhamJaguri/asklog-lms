import { z } from "zod";
import type { AnyApiFunction } from "../../core/types.js";

export const group = "system";

export const functions: AnyApiFunction[] = [
  {
    name: "health",
    auth: "none",
    inputSchema: z.object({}),
    outputSchema: z.object({ status: z.literal("ok") }),
    // Liveness through the function-call path; it never touches the database.
    run: async () => ({ status: "ok" as const }),
  },
];
