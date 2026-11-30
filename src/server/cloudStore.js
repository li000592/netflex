import { getStore } from '@netlify/blobs';
import fs from 'fs';
import path from 'path';

/**
 * User data must not sit in a process-wide cache. Netlify runs many isolates,
 * and a module-level Map kept serving stale watch history after another
 * isolate had already written the blob. Reads go to Blobs with strong
 * consistency, or to the local file fallback when Blobs is not configured.
 */
function getNetlifyBlobStore(name, strong = true) {
  try {
    return strong ? getStore({ name, consistency: 'strong' }) : getStore(name);
  } catch {
    try {
      return getStore(name);
    } catch {
      return null;
    }
  }
}

function localFilePath(storeName, key) {
  const dir = path.join(process.cwd(), '.data');
  const safeKey = String(key).replace(/[^a-zA-Z0-9_-]/g, '_');
  return { dir, filePath: path.join(dir, `${storeName}_${safeKey}.json`) };
}

function readLocal(storeName, key) {
  try {
    const { filePath } = localFilePath(storeName, key);
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function writeLocal(storeName, key, value) {
  try {
    const { dir, filePath } = localFilePath(storeName, key);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(value), 'utf8');
  } catch {
    // local fallback is best-effort
  }
}

export async function getCloudItem(storeName, key) {
  const store = getNetlifyBlobStore(storeName, true);
  if (store) {
    try {
      const data = await store.get(key, { type: 'json' });
      return data === undefined ? null : data;
    } catch (err) {
      if (err?.name === 'BlobsConsistencyError') {
        try {
          const fallbackStore = getNetlifyBlobStore(storeName, false);
          if (fallbackStore) {
            const data = await fallbackStore.get(key, { type: 'json' });
            return data === undefined ? null : data;
          }
        } catch {
          // ignore
        }
      }
      // Blobs is not actually available in this process (local dev).
    }
  }
  return readLocal(storeName, key);
}

export async function setCloudItem(storeName, key, value) {
  const store = getNetlifyBlobStore(storeName);
  if (store) {
    try {
      await store.setJSON(key, value);
      return value;
    } catch {
      console.warn(`[CloudStore] Netlify Blobs set failed for ${storeName}`);
    }
  }
  writeLocal(storeName, key, value);
  return value;
}
