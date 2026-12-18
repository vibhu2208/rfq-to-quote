import { cache } from "react";

export type DbTarget = "main" | "demo";

export const DEMO_USER_EMAIL = "demo@rfq.local";

type DbTargetStore = {
  getStore(): DbTarget | undefined;
  enterWith(target: DbTarget): void;
  run<T>(target: DbTarget, fn: () => T): T;
};

type RequestDbTargetRef = {
  current: DbTarget | undefined;
};

type RequestTargetBinding = {
  read(): DbTarget | undefined;
  write(target: DbTarget): void;
};

const fallbackStore: DbTargetStore = (() => {
  let current: DbTarget | undefined;
  return {
    getStore: () => current,
    enterWith: (target) => {
      current = target;
    },
    run: (target, fn) => {
      const previous = current;
      current = target;
      try {
        return fn();
      } finally {
        current = previous;
      }
    },
  };
})();

function store(): DbTargetStore {
  const g = globalThis as typeof globalThis & {
    __quoteflowDbTargetStore?: DbTargetStore;
  };
  return g.__quoteflowDbTargetStore ?? fallbackStore;
}

function requestBinding(): RequestTargetBinding | undefined {
  const g = globalThis as typeof globalThis & {
    __quoteflowRequestDbTarget?: RequestTargetBinding;
  };
  return g.__quoteflowRequestDbTarget;
}

/** One mutable ref per React/Next request so demo vs main survives async boundaries. */
const requestDbTargetRef = cache((): RequestDbTargetRef => ({ current: undefined }));

function readRequestDbTarget(): DbTarget | undefined {
  try {
    return requestDbTargetRef().current;
  } catch {
    return undefined;
  }
}

function writeRequestDbTarget(target: DbTarget): void {
  try {
    requestDbTargetRef().current = target;
  } catch {
    // Outside a React request (scripts / auth authorize). ALS/request store still applies.
  }
}

export function dbTargetForEmail(email: string | null | undefined): DbTarget {
  return email?.trim().toLowerCase() === DEMO_USER_EMAIL ? "demo" : "main";
}

export function getDbTarget(): DbTarget {
  return (
    store().getStore() ??
    requestBinding()?.read() ??
    readRequestDbTarget() ??
    "main"
  );
}

export function enterDbTarget(target: DbTarget): void {
  writeRequestDbTarget(target);
  requestBinding()?.write(target);
  store().enterWith(target);
}

export function runWithDbTarget<T>(target: DbTarget, fn: () => T): T {
  writeRequestDbTarget(target);
  requestBinding()?.write(target);
  return store().run(target, () => {
    writeRequestDbTarget(target);
    requestBinding()?.write(target);
    return fn();
  });
}

export function setDbTargetStore(next: DbTargetStore): void {
  const g = globalThis as typeof globalThis & {
    __quoteflowDbTargetStore?: DbTargetStore;
  };
  g.__quoteflowDbTargetStore = next;
}

export function setRequestDbTargetBinding(next: RequestTargetBinding): void {
  const g = globalThis as typeof globalThis & {
    __quoteflowRequestDbTarget?: RequestTargetBinding;
  };
  g.__quoteflowRequestDbTarget = next;
}
