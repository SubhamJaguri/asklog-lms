import type { ApiErrorCode } from "./types.js";

/**
 * A refusal a function means to show the caller. Its message reaches the
 * client verbatim; any other thrown error becomes "Internal error".
 */
export class ApiError extends Error {
  override readonly name = "ApiError";

  constructor(
    message: string,
    readonly code?: ApiErrorCode,
  ) {
    super(message);
  }
}
