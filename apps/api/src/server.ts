import express from "express";

// No routes yet: this is the empty server the api grows from.
const app = express();
const port = Number(process.env.PORT ?? 5021);

app.listen(port, () => {
  console.log(`api listening on http://localhost:${port}`);
});
