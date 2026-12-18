import { AsyncLocalStorage } from "node:async_hooks";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import {
  setDbTargetStore,
  setRequestDbTargetBinding,
  type DbTarget,
} from "@/lib/db-context";

const dbTargetStore = new AsyncLocalStorage<DbTarget>();
setDbTargetStore(dbTargetStore);

/** Next keeps this request object across awaits; ALS.enterWith does not. */
const requestTargets = new WeakMap<object, DbTarget>();

function currentRequestStore(): object | undefined {
  try {
    return workUnitAsyncStorage.getStore() ?? undefined;
  } catch {
    return undefined;
  }
}

setRequestDbTargetBinding({
  read: () => {
    const store = currentRequestStore();
    return store ? requestTargets.get(store) : undefined;
  },
  write: (target) => {
    const store = currentRequestStore();
    if (store) requestTargets.set(store, target);
  },
});
