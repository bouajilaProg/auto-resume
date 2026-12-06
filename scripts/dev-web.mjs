import { spawn } from "node:child_process";
import { createServer } from "node:net";

const probe = createServer();
await new Promise((resolve, reject) => {
  probe.once("error", reject);
  probe.listen(0, "127.0.0.1", resolve);
});
const apiPort = String(probe.address().port);
await new Promise(resolve => probe.close(resolve));

const api = spawn("pnpm", ["--filter", "@autoresume/api", "dev"], {
  stdio: "inherit", env: { ...process.env, PORT: apiPort, HOST: "127.0.0.1", AUTORESUME_API_ONLY: "1",
    BETTER_AUTH_URL: process.env.PORTLESS_URL || process.env.BETTER_AUTH_URL || `http://localhost:${process.env.PORT || 16001}` }, detached: true,
});
const web = spawn("pnpm", ["--filter", "@autoresume/web", "dev"], {
  stdio: "inherit", env: { ...process.env, AUTORESUME_API_PORT: apiPort }, detached: true,
});

let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of [api, web]) {
    if (!child.pid) continue;
    try { process.kill(-child.pid, "SIGTERM"); }
    catch (error) { if (error.code !== "ESRCH") console.error(error); }
  }
  process.exitCode = code;
}
for (const child of [api, web]) {
  child.on("exit", code => stop(code ?? 1));
  child.on("error", error => { console.error(error); stop(1); });
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
