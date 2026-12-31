import { PrismaClient } from "@prisma/client";
import { runtimeDatabaseUrl } from "@/lib/database-url";
import { getDbTarget, type DbTarget } from "@/lib/db-context";
import "@/lib/db-context-node";

if (typeof window !== "undefined") {
  throw new Error("Prisma can only be used on the server");
}

/** Bump when schema relations or the runtime database URL change so dev HMR drops a stale PrismaClient. */
const PRISMA_CLIENT_VERSION = "quote-source-v2-local-pool-5";

type PrismaGlobal = {
  main?: PrismaClient;
  demo?: PrismaClient;
  prismaVersion?: string;
};

const globalForPrisma = globalThis as unknown as {
  quoteflowPrisma?: PrismaGlobal;
};

function stores(): PrismaGlobal {
  if (!globalForPrisma.quoteflowPrisma) {
    globalForPrisma.quoteflowPrisma = {};
  }
  return globalForPrisma.quoteflowPrisma;
}

function disconnectIfStale() {
  const store = stores();
  if (
    process.env.NODE_ENV !== "production" &&
    store.prismaVersion &&
    store.prismaVersion !== PRISMA_CLIENT_VERSION
  ) {
    void store.main?.$disconnect().catch(() => undefined);
    void store.demo?.$disconnect().catch(() => undefined);
    store.main = undefined;
    store.demo = undefined;
  }
}

function createClient(url: string | undefined) {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    datasources: url ? { db: { url } } : undefined,
  });
}

function getMainPrisma(): PrismaClient {
  disconnectIfStale();
  const store = stores();
  if (!store.main) {
    store.main = createClient(runtimeDatabaseUrl(process.env.DATABASE_URL));
    store.prismaVersion = PRISMA_CLIENT_VERSION;
  }
  return store.main;
}

function getDemoPrisma(): PrismaClient {
  const demoUrl = runtimeDatabaseUrl(process.env.DEMO_DATABASE_URL?.trim());
  if (!demoUrl) {
    throw new Error("DEMO_DATABASE_URL is not set");
  }
  disconnectIfStale();
  const store = stores();
  if (!store.demo) {
    store.demo = createClient(demoUrl);
    store.prismaVersion = PRISMA_CLIENT_VERSION;
  }
  return store.demo;
}

export function getPrismaForTarget(target: DbTarget): PrismaClient {
  return target === "demo" ? getDemoPrisma() : getMainPrisma();
}

function currentClient(): PrismaClient {
  return getPrismaForTarget(getDbTarget());
}

/**
 * Production `DATABASE_URL` often includes `connection_limit=1` (Render Postgres +
 * PgBouncer). Concurrent Prisma queries then serialize on one socket — do not
 * overlap optional writes with hot-path reads in the same request.
 *
 * The exported client follows the current login: demo session → RFQ demo DB,
 * every other session → the working DATABASE_URL.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = currentClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
