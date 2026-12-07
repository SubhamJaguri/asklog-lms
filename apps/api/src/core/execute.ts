import { spend } from "./budget.js";
import { ApiError } from "./errors.js";
import { isPublic, type AnyApiFunction, type Envelope, type RequestContext } from "./types.js";

/**
 * Runs one function end to end: who may call, input validation, the function,
 * output validation. Never throws: every outcome is an envelope, so one
 * failing call in a batch leaves the others alone.
 */
export async function executeFunction(fn: AnyApiFunction, rawInput: unknown, ctx: RequestContext): Promise<Envelope> {
  try {
    let output: unknown;
    // Before any work, including a protected function's checks; every call in a batch counts.
    if (fn.budget && !spend(fn.name, ctx.client ?? "unknown", fn.budget)) {
      throw new ApiError("Too many requests. Wait a minute, then try again.", "RATE_LIMITED");
    }
    if (isPublic(fn)) {
      output = await fn.run(parseInput(fn, rawInput), ctx);
    } else {
      // Who may call comes first, so a caller who may not learns nothing about the input.
      const { caller } = ctx;
      if (!caller) throw new ApiError("Sign in to do this.", "UNAUTHENTICATED");
      if (fn.auth === "admin" && caller.role !== "admin") throw new ApiError("Only an admin can do this.", "FORBIDDEN");
      output = await fn.run(parseInput(fn, rawInput), { ...ctx, caller });
    }
    return { status: "ok", output: fn.outputSchema.parse(output) };
  } catch (error) {
    if (error instanceof ApiError) {
      return { status: "error", errorMessage: error.message, ...(error.code && { errorCode: error.code }) };
    }
    // Database and framework errors may carry queries or personal data: log the name only.
    console.error(`[${fn.name}] Internal error`, error instanceof Error ? error.name : typeof error);
    return { status: "error", errorMessage: "Internal error" };
  }
}

function parseInput(fn: AnyApiFunction, rawInput: unknown): unknown {
  const parsed = fn.inputSchema.safeParse(rawInput ?? {});
  if (parsed.success) return parsed.data;
  const details = parsed.error.issues
    .map((issue) => (issue.path.length ? `${issue.path.join(".")}: ${issue.message}` : issue.message))
    .join("; ");
  throw new ApiError(`Invalid input: ${details}`, "INVALID_INPUT");
}
