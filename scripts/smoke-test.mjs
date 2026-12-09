import net from "node:net";

const baseUrl = process.argv[2];
if (!baseUrl) {
  console.error("Usage: node scripts/smoke-test.mjs <base-url>");
  process.exit(2);
}

const results = [];
async function check(name, fn) {
  try { await fn(); console.log(`PASS ${name}`); results.push(true); }
  catch (error) { console.log(`FAIL ${name}: ${error.message}`); results.push(false); }
}

await check("proxy health returns 200", async () => {
  const response = await fetch(new URL("/health", baseUrl));
  if (response.status !== 200) throw new Error(`expected 200, got ${response.status}`);
});
await check("web root returns 200", async () => {
  const response = await fetch(new URL("/", baseUrl));
  if (response.status !== 200) throw new Error(`expected 200, got ${response.status}`);
});

function portReachable(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    socket.setTimeout(1000);
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => { socket.destroy(); resolve(false); });
  });
}

for (const [name, port] of [["mysql", 3306], ["redis", 6379], ["analytics", 8000], ["api direct", 4000], ["web direct", 3000]]) {
  await check(`${name} port ${port} is not reachable`, async () => {
    if (await portReachable(port)) throw new Error("port is reachable");
  });
}

if (results.includes(false)) process.exit(1);
