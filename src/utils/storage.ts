import { YjsUpdate, YjsSnapshot, StoredUpdate, StoredSnapshot } from '../types';

const UPDATES_KEY = 'yjs-playground-updates';
const SNAPSHOTS_KEY = 'yjs-playground-snapshots';

// Convert Uint8Array to number array for JSON serialization
function uint8ArrayToArray(data: Uint8Array): number[] {
  return Array.from(data);
}

// Convert number array back to Uint8Array
function arrayToUint8Array(data: number[]): Uint8Array {
  return new Uint8Array(data);
}

export function saveUpdates(updates: YjsUpdate[]): void {
  const storedUpdates: StoredUpdate[] = updates.map(update => ({
    id: update.id,
    data: uint8ArrayToArray(update.data),
    timestamp: update.timestamp,
    size: update.size,
    origin: update.origin,
    isStale: update.isStale,
    isDeleted: update.isDeleted,
  }));
  localStorage.setItem(UPDATES_KEY, JSON.stringify(storedUpdates));
}

export function loadUpdates(): YjsUpdate[] {
  const stored = localStorage.getItem(UPDATES_KEY);
  if (!stored) return [];
  
  try {
    const storedUpdates: StoredUpdate[] = JSON.parse(stored);
    return storedUpdates.map(update => ({
      id: update.id,
      data: arrayToUint8Array(update.data),
      timestamp: update.timestamp,
      size: update.size,
      origin: update.origin || 'A', // Default to 'A' for backward compatibility
      isStale: update.isStale,
      isDeleted: update.isDeleted,
    }));
  } catch (error) {
    console.error('Failed to load updates:', error);
    return [];
  }
}

export function saveSnapshots(snapshots: YjsSnapshot[]): void {
  const storedSnapshots: StoredSnapshot[] = snapshots.map(snapshot => ({
    id: snapshot.id,
    data: uint8ArrayToArray(snapshot.data),
    timestamp: snapshot.timestamp,
    size: snapshot.size,
  }));
  localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(storedSnapshots));
}

export function loadSnapshots(): YjsSnapshot[] {
  const stored = localStorage.getItem(SNAPSHOTS_KEY);
  if (!stored) return [];
  
  try {
    const storedSnapshots: StoredSnapshot[] = JSON.parse(stored);
    return storedSnapshots.map(snapshot => ({
      id: snapshot.id,
      data: arrayToUint8Array(snapshot.data),
      timestamp: snapshot.timestamp,
      size: snapshot.size,
    }));
  } catch (error) {
    console.error('Failed to load snapshots:', error);
    return [];
  }
}

