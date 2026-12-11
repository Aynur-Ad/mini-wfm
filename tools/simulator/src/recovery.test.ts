import { createServer } from "node:http";
import type { Server, IncomingMessage } from "node:http";
import { once } from "node:events";
import { expect, it } from "vitest";
import { simulate } from "./simulator.ts";
import type { Config } from "./config.ts";
async function start(server: Server, port = 0): Promise<number> {
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return (server.address() as { port: number }).port;
}
async function close(server: Server) {
  if (server.listening) {
    const ended = once(server, "close");
    server.close();
    server.closeAllConnections();
    await ended;
  }
}
async function body(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString());
}
it("gerçek HTTP: API kapalıyken sürer, açılınca gönderir; bir personelin hatası diğerini engellemez", async () => {
  const received: unknown[] = [],
    logs: string[] = [];
  let rejectFirst = true,
    logins = 0;
  const server = createServer((req, res) => {
    void (async () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/api/auth/login") {
        logins++;
        await body(req);
        res.end(
          JSON.stringify({
            accessToken: "test-token",
            expiresIn: 900,
            user: { role: "ADMIN" },
          }),
        );
      } else if (req.url?.startsWith("/api/workforce-users?"))
        res.end(
          JSON.stringify({
            data: [
              { id: 1, isActive: true },
              { id: 2, isActive: true },
            ],
            total: 2,
          }),
        );
      else if (req.url?.startsWith("/api/work-orders?"))
        res.end(
          JSON.stringify({
            data: [
              { id: 11, status: "OPEN", location: { lat: 41, lng: 29 } },
              { id: 12, status: "OPEN", location: { lat: 41.009, lng: 29 } },
              { id: 13, status: "CANCELLED", location: { lat: 42, lng: 30 } },
              { id: 14, status: "OPEN", location: null },
            ],
            total: 4,
          }),
        );
      else {
        const value = await body(req);
        received.push({ url: req.url, value });
        if (rejectFirst) {
          rejectFirst = false;
          res.statusCode = 500;
          res.end(JSON.stringify({ secret: "do not log", lat: 41 }));
        } else res.end('{"updated":true}');
      }
    })().catch(() => {
      res.statusCode = 500;
      res.end("{}");
    });
  });
  const port = await start(server);
  await close(server);
  const config: Config = {
    apiUrl: `http://127.0.0.1:${port}/api`,
    username: "admin",
    password: "private-password",
    count: 2,
    intervalSeconds: 10,
  };
  const controller = new AbortController();
  let rounds = 0;
  try {
    await simulate(config, {
      signal: controller.signal,
      log: (message) => logs.push(message),
      random: () => 0,
      wait: async () => {
        rounds++;
        if (rounds === 1) await start(server, port);
        else if (rounds === 2) await close(server);
        else if (rounds === 3) await start(server, port);
        else controller.abort();
      },
    });
    expect(received).toHaveLength(4);
    expect(logins).toBe(1);
    expect(logs.some((line) => line.includes("1 başarılı, 1 başarısız"))).toBe(
      true,
    );
    expect(logs.some((line) => line.includes("2 başarılı, 0 başarısız"))).toBe(
      true,
    );
    expect(logs.at(-1)).toBe("Simülatör durduruldu.");
    const text = logs.join("\n");
    for (const secret of [
      "private-password",
      "test-token",
      "do not log",
      '"lat"',
      "41.009",
    ])
      expect(text).not.toContain(secret);
    expect(received[0]).toMatchObject({
      url: "/api/workforce-users/1/location",
      value: { lat: 41, lng: 29, recordedAt: expect.any(String) },
    });
  } finally {
    controller.abort();
    await close(server);
  }
});
it("bekleme sırasında Ctrl+C iptali timerı kapatır", async () => {
  const controller = new AbortController();
  const logs: string[] = [];
  const run = simulate(
    {
      apiUrl: "http://localhost/api",
      username: "admin",
      password: "secret",
      count: 1,
      intervalSeconds: 10,
    },
    {
      signal: controller.signal,
      log: (line) => {
        logs.push(line);
        controller.abort();
      },
      fetcher: async () => {
        throw new Error("unavailable");
      },
    },
  );
  await run;
  expect(logs.at(-1)).toBe("Simülatör durduruldu.");
});

it("devam eden HTTP isteği Ctrl+C ile iptal edilir", async () => {
  const controller = new AbortController(),
    logs: string[] = [];
  const server = createServer(() => controller.abort());
  const port = await start(server);
  try {
    await simulate(
      {
        apiUrl: `http://127.0.0.1:${port}/api`,
        username: "admin",
        password: "secret",
        count: 1,
        intervalSeconds: 10,
      },
      { signal: controller.signal, log: (line) => logs.push(line) },
    );
    expect(logs).toEqual(["Simülatör durduruldu."]);
  } finally {
    controller.abort();
    await close(server);
  }
});
