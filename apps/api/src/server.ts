import { createApp } from "./app.js";
import { functions } from "./functions/index.js";

const port = Number(process.env.PORT ?? 5021);

// No one is signed in until the auth module supplies the session lookup.
const app = createApp({ functions, resolveCaller: async () => null });

// Express 5 hands a failed listen (such as a port in use) to this callback.
app.listen(port, (error) => {
  if (error) throw error;
  console.log(`api listening on http://localhost:${port}`);
});
