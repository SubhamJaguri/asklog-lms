/**
 * A small client for the api's function calls (`POST /<group>/<name>`),
 * written against `fetch` only so any web or native client can share it.
 * Only a well-formed envelope counts as an answer; anything else is
 * `unreachable`.
 */

/** `refused`: the api answered with an error envelope. `unreachable`: no usable answer came back. */
export type ApiFailureKind = "refused" | "unreachable";

export interface ApiFailure {
  ok: false;
  kind: ApiFailureKind;
  message: string;
  code?: string;
}

export interface ApiSuccess<T> {
  ok: true;
  output: T;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

/** The part of `fetch` the client uses. */
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal; credentials?: RequestCredentials },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface ApiClientOptions {
  baseUrl: string;
  /** `include` in browsers, so the sign-in cookie travels with calls that need an account. */
  credentials?: RequestCredentials;
  timeoutMs?: number;
  /** Defaults to the global `fetch`. */
  fetch?: FetchLike;
}

const DEFAULT_TIMEOUT_MS = 10_000;

export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));

  return async function callApi<T>(fn: string, input: unknown = {}): Promise<ApiResult<T>> {
    const timeout = AbortSignal.timeout(timeoutMs);
    let response: Awaited<ReturnType<FetchLike>>;
    try {
      response = await fetchFn(`${baseUrl}/${fn}`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(input),
        signal: timeout,
        ...(options.credentials && { credentials: options.credentials }),
      });
    } catch (error) {
      return unreachable(`${fn}: ${error instanceof Error ? error.message : String(error)}`);
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return unreachable(`${fn}: ${response.ok ? "the answer was not JSON" : `HTTP ${response.status}`}`);
    }
    const envelope = readEnvelope<T>(body);
    // A refusal can come with a 4xx (a body that is not JSON, or too large); success only with a 2xx.
    if (envelope && (response.ok || !envelope.ok)) return envelope;
    return unreachable(`${fn}: ${response.ok ? "the answer was not an envelope" : `HTTP ${response.status}`}`);
  };
}

/** A call as every client makes one. */
export type CallApi = <T>(fn: string, input?: unknown) => Promise<ApiResult<T>>;

/** The envelope's result, or undefined when the body is not a well-formed envelope. */
function readEnvelope<T>(body: unknown): ApiResult<T> | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
  const envelope = body as { status?: unknown; output?: unknown; errorMessage?: unknown; errorCode?: unknown };
  if (envelope.status === "ok" && "output" in envelope) return { ok: true, output: envelope.output as T };
  if (envelope.status === "error" && typeof envelope.errorMessage === "string") {
    return {
      ok: false,
      kind: "refused",
      message: envelope.errorMessage,
      ...(typeof envelope.errorCode === "string" && { code: envelope.errorCode }),
    };
  }
  return undefined;
}

function unreachable(message: string): ApiFailure {
  return { ok: false, kind: "unreachable", message: `Could not reach the server (${message}).` };
}
