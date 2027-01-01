import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { createServer } from "vite";
import { expect, test } from "vitest";

test("development serves explicit JSON module imports as JavaScript and ordinary data fetches unchanged", async () => {
  const server = await createServer({ server: { host: "127.0.0.1", port: 0, strictPort: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    await server.listen();
    const addr = server.httpServer?.address() as AddressInfo;
    const url = `http://127.0.0.1:${addr.port}/long-march-rts/data/ages.json`;
    const raw = await fetch(url);
    expect(raw.ok).toBe(true);
    expect(raw.headers.get("content-type")).toContain("application/json");
    expect(await raw.text()).toBe(await readFile(new URL("../../data/ages.json", import.meta.url), "utf8"));
    const module = await fetch(url + "?import");
    expect(module.ok).toBe(true);
    expect(module.headers.get("content-type")).toContain("javascript");
    const source = await module.text();
    expect(source).toContain("export default");
    expect(source).toContain("Primal Age");
  } finally {
    await server.close();
  }
}, 15_000);
