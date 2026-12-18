import { app } from "./app";
import { db, env, logError } from "./config";
import { pruneExpired } from "./modules/sessions";

async function start() {
  await db.$connect();
  const server = app.listen(env.PORT, () =>
    console.log(
      JSON.stringify({ level: "info", event: "listening", port: env.PORT }),
    ),
  );
  const prune = () =>
    pruneExpired().catch((error) => logError("retention_failed", error));
  let pruning = prune();
  const timer = setInterval(() => {
    pruning = pruning.then(prune);
  }, 3_600_000).unref();
  let shuttingDown = false;
  const shutdown = (error?: Error) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (error) {
      logError("listen_failed", error);
      process.exitCode = 1;
    }
    clearInterval(timer);
    const deadline = setTimeout(() => process.exit(1), 20_000).unref();
    server.close(() => {
      void pruning
        .then(() => db.$disconnect())
        .catch((error) => {
          logError("disconnect_failed", error);
          process.exitCode = 1;
        })
        .finally(() => clearTimeout(deadline));
    });
  };
  server.on("error", shutdown);
  process.on("SIGINT", () => shutdown());
  process.on("SIGTERM", () => shutdown());
}
void start().catch(async (error) => {
  logError("startup_failed", error);
  process.exitCode = 1;
  await db.$disconnect();
});
