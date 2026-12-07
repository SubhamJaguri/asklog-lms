import type { UserRole } from "@asklog-lms/contracts";
import type { z } from "zod";
import type { Budget } from "./budget.js";

export type { ApiErrorCode, Envelope } from "@asklog-lms/contracts";

/** The signed-in account a call runs for. */
export interface Caller {
  id: string;
  role: UserRole;
}

/** What the transport knows about a request before any function runs. */
export interface RequestContext {
  /** The signed-in account, or null when no one is. */
  caller: Caller | null;
  /** Who is calling, for request budgets: the client's IP address, when known. */
  client?: string;
}

export interface AuthenticatedContext extends RequestContext {
  caller: Caller;
}

/** `required` (the default): any signed-in account. `admin`: admins only. `none`: anyone. */
export type AuthPolicy = "required" | "admin" | "none";

interface ApiFunctionShape<In, Out> {
  /** `name` within its group; `functions/index.ts` prefixes the group. */
  name: string;
  inputSchema: z.ZodType<In>;
  outputSchema: z.ZodType<Out>;
  /** Calls a minute allowed, per client and in all (./budget.ts); unlimited when absent. */
  budget?: Budget;
}

export interface ProtectedApiFunction<In, Out> extends ApiFunctionShape<In, Out> {
  auth?: "required" | "admin";
  run: (input: In, ctx: AuthenticatedContext) => Promise<Out>;
}

export interface PublicApiFunction<In, Out> extends ApiFunctionShape<In, Out> {
  auth: "none";
  run: (input: In, ctx: RequestContext) => Promise<Out>;
}

export type ApiFunction<In = unknown, Out = unknown> = ProtectedApiFunction<In, Out> | PublicApiFunction<In, Out>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyApiFunction = ApiFunction<any, any>;

export function isPublic(fn: AnyApiFunction): fn is PublicApiFunction<unknown, unknown> {
  return fn.auth === "none";
}
