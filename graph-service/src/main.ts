import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { Transport } from "@nestjs/microservices";
import { AppModule } from "./app.module.js";
import { Neo4j } from "./neo4j.js";
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const config = app.get(ConfigService);
  await app.get(Neo4j).constraints();
  app.connectMicroservice({
    transport: Transport.RMQ,
    options: {
      urls: [config.getOrThrow<string>("RABBITMQ_URL")],
      queue: config.getOrThrow<string>("INVENTORY_QUEUE"),
      queueOptions: { durable: true },
      noAck: false,
      prefetchCount: 1,
    },
  });
  app.connectMicroservice({
    transport: Transport.TCP,
    options: {
      host: config.getOrThrow<string>("GRAPH_HOST"),
      port: config.getOrThrow<number>("GRAPH_PORT"),
    },
  });
  await app.init();
  await app.startAllMicroservices();
}
void bootstrap();
