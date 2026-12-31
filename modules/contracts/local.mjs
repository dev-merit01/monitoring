import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Local demo and reconciliation tests use the same statements as the D1 worker.
export function localContracts(path) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const sqlite = new DatabaseSync(path);
  sqlite.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000");
  sqlite.exec(
    readFileSync(
      new URL(
        "../../cloudflare/migrations/0001_contracts.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  function prepare(sql, values = []) {
    const statement = sqlite.prepare(sql);
    return {
      bind: (...args) => prepare(sql, args),
      first: () => statement.get(...values),
      run: () => statement.run(...values),
      all: () => ({ results: statement.all(...values) }),
    };
  }
  return {
    prepare,
    close: () => sqlite.close(),
    batch(statements) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const result = statements.map((s) => s.all());
        sqlite.exec("COMMIT");
        return result;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
