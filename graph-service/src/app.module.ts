import { GraphQueries } from "./queries.js";
import { QueriesController } from "./queries.controller.js";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { validateEnvironment } from "./config.js";
import { Neo4j } from "./neo4j.js";
import { Projection } from "./projection.js";
import { GraphController } from "./graph.controller.js";
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
  ],
  providers: [Neo4j, Projection, GraphQueries],
  controllers: [GraphController, QueriesController],
})
export class AppModule {}
