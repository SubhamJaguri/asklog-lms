import express, { type Express } from "express";
import { buildRegistry, rpcRouter, type ResolveCaller } from "./core/dispatch.js";
import type { AnyApiFunction } from "./core/types.js";

export interface AppOptions {
  functions: AnyApiFunction[];
  /** Who is signed in on a request. */
  resolveCaller: ResolveCaller;
}

/** The api's HTTP app, without listening, so tests can run it on any port. */
export function createApp({ functions, resolveCaller }: AppOptions): Express {
  const app = express();
  // Behind Traefik: req.protocol and req.ip come from its forwarded headers.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  // Liveness for this process only: it never touches the database, so a
  // database outage does not restart the api.
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use(rpcRouter(buildRegistry(functions), resolveCaller));
  return app;
}
