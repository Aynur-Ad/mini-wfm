import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PassThrough } from "node:stream";

const mocks = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  run: vi.fn(),
  constraints: vi.fn(),
  delay: vi.fn(),
  logConsumer: undefined as undefined | ((stream: PassThrough) => void),
}));
vi.mock("node:timers/promises", () => ({ setTimeout: mocks.delay }));
vi.mock("testcontainers", async (importOriginal) => {
  const original = await importOriginal<typeof import("testcontainers")>();
  return {
    ...original,
    GenericContainer: class {
      withEnvironment() {
        return this;
      }
      withExposedPorts() {
        return this;
      }
      withWaitStrategy() {
        return this;
      }
      withStartupTimeout() {
        return this;
      }
      withLogConsumer(consumer: (stream: PassThrough) => void) {
        mocks.logConsumer = consumer;
        return this;
      }
      start = mocks.start;
    },
  };
});
vi.mock("../neo4j.js", () => ({
  Neo4j: class {
    run = mocks.run;
    constraints = mocks.constraints;
  },
}));
import { startTestNeo4j, NEO4J_READY_TIMEOUT } from "./neo4j-test.helper.js";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.logConsumer = undefined;
  mocks.stop.mockResolvedValue(undefined);
  mocks.start.mockResolvedValue({
    getHost: () => "localhost",
    getMappedPort: () => 17474,
    stop: mocks.stop,
  });
  mocks.run.mockResolvedValue([{ columns: ["ready"], data: [{ row: [1] }] }]);
  mocks.constraints.mockResolvedValue(undefined);
  mocks.delay.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

it("waits for database transactions before creating constraints", async () => {
  mocks.run.mockRejectedValueOnce(new Error("database starting"));
  mocks.constraints.mockImplementation(async () => {
    expect(mocks.run).toHaveBeenCalledTimes(2);
  });
  const fixture = await startTestNeo4j();
  expect(fixture.container.getMappedPort(7474)).toBe(17474);
  expect(mocks.run).toHaveBeenLastCalledWith([
    { statement: "RETURN 1 AS ready" },
  ]);
  expect(mocks.delay).toHaveBeenCalledWith(500);
  expect(mocks.constraints).toHaveBeenCalledOnce();
  expect(mocks.stop).not.toHaveBeenCalled();
});

it("preserves startup failures with actionable Docker diagnostics", async () => {
  const cause = new Error("Docker daemon unavailable");
  mocks.start.mockRejectedValueOnce(cause);
  const failure = await startTestNeo4j().catch((error: Error) => error);
  expect(failure).toMatchObject({ cause });
  expect((failure as Error).message).toContain(
    "docker pull neo4j:5.26-community",
  );
  expect(mocks.run).not.toHaveBeenCalled();
});

it("bounds database readiness retries and stops the failed test container", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValueOnce(0);
  clock.mockReturnValue(NEO4J_READY_TIMEOUT);
  mocks.run.mockRejectedValue(new Error("database unavailable"));
  await expect(startTestNeo4j()).rejects.toMatchObject({
    cause: expect.objectContaining({
      message: expect.stringContaining("sorguya hazır olmadı"),
    }),
  });
  expect(mocks.stop).toHaveBeenCalledOnce();
  expect(mocks.constraints).not.toHaveBeenCalled();
});

it("retains the real setup failure even when cleanup also fails", async () => {
  const cause = new Error("constraint setup failed");
  mocks.constraints.mockRejectedValue(cause);
  mocks.stop.mockRejectedValue(new Error("cleanup failed"));
  await expect(startTestNeo4j()).rejects.toMatchObject({ cause });
  expect(mocks.stop).toHaveBeenCalledOnce();
});

it("includes the container log tail when startup fails", async () => {
  mocks.start.mockImplementation(async () => {
    const logs = new PassThrough();
    mocks.logConsumer?.(logs);
    logs.write("Neo4j failed to allocate memory");
    throw new Error("container exited");
  });
  await expect(startTestNeo4j()).rejects.toThrow(
    "Neo4j failed to allocate memory",
  );
});
