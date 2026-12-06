const DB_NAME = "signature-navy-vocabulary";
const VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("cards")) db.createObjectStore("cards", { keyPath: "id" });
      if (!db.objectStoreNames.contains("reviews")) db.createObjectStore("reviews", { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(storeName, mode, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const result = action(store);
    tx.oncomplete = () => resolve(result?.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const db = {
  all(store) { return transact(store, "readonly", (s) => s.getAll()); },
  get(store, key) { return transact(store, "readonly", (s) => s.get(key)); },
  put(store, value) { return transact(store, "readwrite", (s) => s.put(value)); },
  async bulkPut(store, values) {
    if (!values.length) return;
    const database = await openDb();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(store, "readwrite");
      const objectStore = tx.objectStore(store);
      values.forEach((value) => objectStore.put(value));
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
  },
  delete(store, key) { return transact(store, "readwrite", (s) => s.delete(key)); },
  clear(store) { return transact(store, "readwrite", (s) => s.clear()); },
};
