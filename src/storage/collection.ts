import { LocalStorage } from "@raycast/api";

type Listener<T> = (rows: T[]) => void;

// Queue read-modify-write operations per collection. A second action can arrive while a write is still in flight.
export function collection<T>(key: string, afterWrite?: (rows: T[]) => Promise<void>) {
  const listeners = new Set<Listener<T>>();
  let pending = Promise.resolve();

  async function load(): Promise<T[]> {
    const json = await LocalStorage.getItem<string>(key);
    if (json === undefined) return [];
    const rows: unknown = JSON.parse(json);
    if (!Array.isArray(rows)) throw new Error("Could not read saved " + key + ".");
    return rows;
  }

  function update(transform: (rows: T[]) => T[]): Promise<T[]> {
    const action = pending.then(async () => {
      const rows = transform(await load());
      await LocalStorage.setItem(key, JSON.stringify(rows));
      for (const listener of listeners) listener(rows);
      await afterWrite?.(rows);
      return rows;
    });
    pending = action.then(
      () => undefined,
      () => undefined,
    );
    return action;
  }

  return {
    read: () => pending.then(load),
    update,
    subscribe(listener: Listener<T>) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type Collection<T> = ReturnType<typeof collection<T>>;
