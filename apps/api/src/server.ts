import { createApp } from "./app.js";
import { applyAdminEmails, authRouter, reportAuth, webCors } from "./auth/index.js";
import { getSessionUser } from "./auth/session.js";
import { functions } from "./functions/index.js";

const port = Number(process.env.PORT ?? 5021);

const app = createApp({ functions, resolveCaller: getSessionUser, before: [webCors(), authRouter()] });

reportAuth();
applyAdminEmails().catch((error: unknown) => console.error("[auth] could not apply ADMIN_EMAILS", error));

// Express 5 hands a failed listen (such as a port in use) to this callback.
app.listen(port, (error) => {
  if (error) throw error;
  console.log(`api listening on http://localhost:${port}`);
});
