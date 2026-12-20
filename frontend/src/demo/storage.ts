import { inside } from "../lib/address";

/** What a visitor saves stays in their own browser, as the whole database in one entry. */

export interface Kept {
  /** Which version of the demo it belongs to. Another version cannot read it. */
  build: string;
  database: Uint8Array<ArrayBuffer>;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("mqi-demo", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("kept");
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("storage"));
    };
  });
}

async function within<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction("kept", mode);
      const request = act(transaction.objectStore("kept"));
      transaction.oncomplete = () => {
        resolve(request.result);
      };
      transaction.onabort = () => {
        reject(transaction.error ?? new Error("storage"));
      };
    });
  } finally {
    database.close();
  }
}

export const kept = () =>
  within("readonly", (store) => store.get("database") as IDBRequest<Kept | undefined>);
export const keep = (content: Kept) =>
  within("readwrite", (store) => store.put(content, "database"));

/** What Python needs, and which version of the demo is published now. Always asked for again,
 * because the files of an older version are gone. */
export const currentContent = async (): Promise<{ build: string }> => {
  const answer = await fetch(inside("/runtime/content.json"), { cache: "no-cache" });
  if (!answer.ok) throw new Error(String(answer.status));
  return (await answer.json()) as { build: string };
};
