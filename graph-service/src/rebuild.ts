import "reflect-metadata";
import "dotenv/config";
import { ClientProxyFactory, Transport } from "@nestjs/microservices";
import { lastValueFrom, timeout } from "rxjs";
const client = (host: string, port: number) =>
  ClientProxyFactory.create({
    transport: Transport.TCP,
    options: { host, port },
  });
const workforce = client(
    process.env.WORKFORCE_HOST ?? "localhost",
    Number(process.env.WORKFORCE_PORT ?? 4001),
  ),
  graph = client(
    process.env.GRAPH_HOST === "0.0.0.0"
      ? "localhost"
      : (process.env.GRAPH_HOST ?? "localhost"),
    Number(process.env.GRAPH_PORT ?? 4003),
  );
try {
  const events = await lastValueFrom(
    workforce
      .send("exportInventoryGraph", {
        data: {},
        actor: null,
        correlationId: "graph-rebuild",
      })
      .pipe(timeout(600000)),
  );
  const result = await lastValueFrom(
    graph.send("rebuildInventoryGraph", events).pipe(timeout(600000)),
  );
  console.log(result);
} catch {
  console.error(
    "Graf yeniden oluşturulamadı; servis bağlantılarını kontrol edin",
  );
  process.exitCode = 1;
} finally {
  workforce.close();
  graph.close();
}
