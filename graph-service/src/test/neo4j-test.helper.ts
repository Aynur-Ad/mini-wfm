import { setTimeout as delay } from "node:timers/promises";
import { ConfigService } from "@nestjs/config";
import { GenericContainer, Wait } from "testcontainers";
import type { StartedTestContainer } from "testcontainers";
import { Neo4j } from "../neo4j.js";

export const NEO4J_TEST_IMAGE = "neo4j:5.26-community";
export const NEO4J_STARTUP_TIMEOUT = 240_000;
export const NEO4J_READY_TIMEOUT = 60_000;
// Includes image preparation, container startup, database readiness and constraints.
export const NEO4J_SETUP_TIMEOUT = 420_000;

export async function startTestNeo4j() {
  let container: StartedTestContainer | undefined;
  let logs = "";
  try {
    container = await new GenericContainer(NEO4J_TEST_IMAGE)
      .withEnvironment({
        NEO4J_AUTH: "neo4j/test_password",
        NEO4J_server_memory_heap_initial__size: "128m",
        NEO4J_server_memory_heap_max__size: "256m",
        NEO4J_server_memory_pagecache_size: "128m",
      })
      .withExposedPorts(7474)
      .withLogConsumer((stream) => {
        const append = (chunk: Buffer) => {
          logs = (logs + chunk.toString()).slice(-12_000);
        };
        stream.on("data", append);
        stream.on("err", append);
      })
      .withWaitStrategy(
        Wait.forHttp("/", 7474, { abortOnContainerExit: true })
          .withHeaders({ Accept: "application/json" })
          .forStatusCode(200),
      )
      .withStartupTimeout(NEO4J_STARTUP_TIMEOUT)
      .start();
    const neo = new Neo4j(
      new ConfigService({
        NEO4J_URL: `http://${container.getHost()}:${container.getMappedPort(7474)}`,
        NEO4J_USER: "neo4j",
        NEO4J_PASSWORD: "test_password",
      }),
    );
    // HTTP discovery can respond before the neo4j database accepts transactions.
    const deadline = Date.now() + NEO4J_READY_TIMEOUT;
    for (;;) {
      try {
        await neo.run([{ statement: "RETURN 1 AS ready" }]);
        break;
      } catch (cause) {
        if (Date.now() >= deadline) {
          throw new Error(
            "Neo4j HTTP açıldı ancak veritabanı sorguya hazır olmadı.",
            {
              cause,
            },
          );
        }
        await delay(500);
      }
    }
    await neo.constraints();
    return { container, neo };
  } catch (cause) {
    if (container) await container.stop().catch(() => {});
    throw new Error(
      `Neo4j entegrasyon testi hazırlanamadı. Docker Desktop Linux engine durumunu kontrol edin; ` +
        `önce docker pull ${NEO4J_TEST_IMAGE} çalıştırın. ` +
        `Ayrıntılı teşhis için DEBUG=testcontainers* ile testi tekrarlayın.` +
        (logs ? `\nSon Neo4j konteyner logları:\n${logs}` : ""),
      { cause },
    );
  }
}
