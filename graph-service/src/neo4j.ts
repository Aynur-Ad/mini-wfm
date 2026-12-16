import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
export interface Statement {
  statement: string;
  parameters?: Record<string, unknown>;
}
export interface NeoResult {
  columns: string[];
  data: { row: unknown[] }[];
}
@Injectable()
export class Neo4j {
  constructor(private readonly config: ConfigService) {}
  async request(path: string, statements: Statement[] = [], method = "POST") {
    const response = await fetch(
      new URL(path, this.config.getOrThrow<string>("NEO4J_URL")),
      {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization:
            "Basic " +
            Buffer.from(
              this.config.getOrThrow<string>("NEO4J_USER") +
                ":" +
                this.config.getOrThrow<string>("NEO4J_PASSWORD"),
            ).toString("base64"),
        },
        ...(method === "DELETE"
          ? {}
          : { body: JSON.stringify({ statements }) }),
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!response.ok) throw new Error("Neo4j erişilemiyor");
    const body = (await response.json()) as {
      errors: { code: string; message: string }[];
      results: NeoResult[];
      commit?: string;
    };
    if (body.errors?.length)
      throw new Error("Neo4j sorgusu başarısız: " + body.errors[0].code);
    return body;
  }
  async run(statements: Statement[]) {
    return (await this.request("/db/neo4j/tx/commit", statements)).results;
  }
  async transaction<T>(
    fn: (run: (s: Statement[]) => Promise<NeoResult[]>) => Promise<T>,
  ): Promise<T> {
    const start = await this.request("/db/neo4j/tx");
    if (!start.commit) throw new Error("Neo4j transaction açılamadı");
    const commit = new URL(start.commit).pathname,
      path = commit.replace(/\/commit$/, "");
    try {
      const result = await fn(
        async (s) => (await this.request(path, s)).results,
      );
      await this.request(commit);
      return result;
    } catch (e) {
      await this.request(path, [], "DELETE").catch(() => {});
      throw e;
    }
  }
  async constraints() {
    for (const label of ["Warehouse", "Material", "Team", "WorkOrder"])
      await this.run([
        {
          statement: `CREATE CONSTRAINT ${label.toLowerCase()}_id IF NOT EXISTS FOR (n:${label}) REQUIRE n.id IS UNIQUE`,
        },
      ]);
    await this.run([
      {
        statement:
          "CREATE CONSTRAINT projection_key IF NOT EXISTS FOR (n:ProjectionVersion) REQUIRE n.key IS UNIQUE",
      },
    ]);
  }
}
