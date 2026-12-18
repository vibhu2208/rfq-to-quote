import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env" });
config({ path: ".env.local", override: false });

function requireDemoDatabaseUrl(): string {
  const demoUrl = process.env.DEMO_DATABASE_URL?.trim();
  if (!demoUrl) {
    console.error("DEMO_DATABASE_URL is missing from the env files");
    process.exit(1);
  }
  return demoUrl;
}

const demoUrl = requireDemoDatabaseUrl();

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;
  let dollarTag: string | null = null;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      current += ch;
      if (ch === "\n") inLineComment = false;
      continue;
    }

    if (inBlockComment) {
      current += ch;
      if (ch === "*" && next === "/") {
        current += "/";
        i += 1;
        inBlockComment = false;
      }
      continue;
    }

    if (dollarTag) {
      current += ch;
      if (sql.startsWith(dollarTag, i)) {
        current += dollarTag.slice(1);
        i += dollarTag.length - 1;
        dollarTag = null;
      }
      continue;
    }

    if (!inSingle && !inDouble && ch === "-" && next === "-") {
      current += ch;
      inLineComment = true;
      continue;
    }

    if (!inSingle && !inDouble && ch === "/" && next === "*") {
      current += ch;
      inBlockComment = true;
      continue;
    }

    if (!inDouble && ch === "'") {
      current += ch;
      if (inSingle && next === "'") {
        current += next;
        i += 1;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }

    if (!inSingle && ch === '"') {
      current += ch;
      inDouble = !inDouble;
      continue;
    }

    if (!inSingle && !inDouble && ch === "$") {
      const match = sql.slice(i).match(/^\$[A-Za-z0-9_]*\$/);
      if (match) {
        dollarTag = match[0];
        current += match[0];
        i += match[0].length - 1;
        continue;
      }
    }

    if (!inSingle && !inDouble && ch === ";") {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = "";
      continue;
    }

    current += ch;
  }

  const trimmed = current.trim();
  if (trimmed) statements.push(trimmed);
  return statements;
}

async function applySchema() {
  const schemaPath = path.join(process.cwd(), "prisma", "demo-schema.sql");
  const sql = readFileSync(schemaPath, "utf8");
  const statements = splitSqlStatements(sql);
  const connectionString = demoUrl
    .replace(/([?&])sslmode=[^&]*/i, "$1")
    .replace(/[?&]$/, "");
  const client = new pg.Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  console.log(`Applying ${statements.length} SQL statements to the demo database...`);
  await client.connect();
  try {
    for (let i = 0; i < statements.length; i += 1) {
      const statement = statements[i];
      try {
        await client.query(statement);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        // Safe to continue when re-running on a partially created empty demo DB.
        if (/already exists/i.test(message)) continue;
        throw new Error(`Statement ${i + 1}/${statements.length} failed: ${message}`);
      }
      if ((i + 1) % 25 === 0 || i + 1 === statements.length) {
        console.log(`  ${i + 1}/${statements.length}`);
      }
    }
  } finally {
    await client.end();
  }
}

async function main() {
  await applySchema();

  const bootstrap = spawnSync("npx", ["tsx", "prisma/demo-bootstrap.ts"], {
    stdio: "inherit",
    env: {
      ...process.env,
      DEMO_DATABASE_URL: demoUrl,
    },
    shell: true,
  });

  if (bootstrap.status !== 0) {
    process.exit(bootstrap.status ?? 1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "demo setup failed");
  process.exit(1);
});
