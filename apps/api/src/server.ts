import { createServer } from "node:http";
import { createApp } from "./app";
import { getAnalyticsApiKey, getAnalyticsUrl, getJwtSecret } from "./config";

getJwtSecret();
getAnalyticsApiKey();
getAnalyticsUrl();

const port = Number(process.env.PORT ?? 4000);
const server = createServer(createApp());

server.listen(port, () => {
  console.log(`API listening on port ${port}`);
});

const shutdown = (signal: string) => {
  console.log(`Received ${signal}, shutting down`);
  server.close((error) => {
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
