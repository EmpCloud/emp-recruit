import { describe, expect, it, vi } from "vitest";
const files = vi.hoisted(() => vi.fn());
vi.mock("node:fs/promises", () => ({ readdir: files }));
import { SqlMigrationSource } from "../db/adapters/migration-source";

describe("SQL migration source", () => {
  it("discovers only TypeScript migrations in development", async () => {
    files.mockResolvedValue(["037_job_archive.ts", "001_initial_schema.ts", "037_job_archive.js", "037_job_archive.d.ts", "037_job_archive.js.map"]);
    expect(await new SqlMigrationSource("/source", ".ts").getMigrations()).toEqual(["001_initial_schema.ts", "037_job_archive.ts"]);
  });
  it("discovers compiled migrations without loading source maps", async () => {
    files.mockResolvedValue(["037_job_archive.js.map", "037_job_archive.js", "001_initial_schema.js", "037_job_archive.ts"]);
    expect(await new SqlMigrationSource("/compiled", ".js").getMigrations()).toEqual(["001_initial_schema.js", "037_job_archive.js"]);
  });
  it("preserves the migration history names when switching to a compiled server", () => {
    const source = new SqlMigrationSource("/compiled", ".js");
    expect(source.getMigrationName("001_initial_schema.js")).toBe("001_initial_schema.ts");
    expect(source.getMigrationName("037_job_archive.js")).toBe("037_job_archive.ts");
  });
  it("leaves existing TypeScript identifiers unchanged", () => {
    expect(new SqlMigrationSource("/source", ".ts").getMigrationName("036_recruitment_audit_data_cleanup.ts")).toBe("036_recruitment_audit_data_cleanup.ts");
  });
});
