import express from "express";

const app = express();
const port = Number(process.env.PORT ?? 5021);

// Liveness for this process only: it never touches the database, so a
// database outage does not restart the api.
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.listen(port, () => {
  console.log(`api listening on http://localhost:${port}`);
});
