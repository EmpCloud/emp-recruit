import { readdir } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import type { Knex } from "knex";

/** Existing databases record .ts filenames. Keep those identifiers when loading
 * the corresponding compiled .js files, so production does not rerun migrations.
 */
export class SqlMigrationSource implements Knex.MigrationSource<string> {
  constructor(private directory: string, private extension: ".ts" | ".js") {}

  async getMigrations(): Promise<string[]> {
    return (await readdir(this.directory))
      .filter((name) => name.endsWith(this.extension) && !name.endsWith(".d.ts"))
      .sort();
  }

  getMigrationName(filename: string): string {
    return filename.replace(/\.(js|ts)$/, ".ts");
  }

  async getMigration(filename: string): Promise<Knex.Migration> {
    return createRequire(__filename)(path.join(this.directory, filename));
  }
}
