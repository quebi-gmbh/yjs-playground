export interface YjsUpdate {
  id: string;
  data: Uint8Array;
  timestamp: number;
  size: number;
  origin: 'A' | 'B';
  isStale?: boolean;
  isDeleted?: boolean;
}

export interface YjsSnapshot {
  id: string;
  data: Uint8Array;
  timestamp: number;
  size: number;
}

export interface StoredUpdate {
  id: string;
  data: number[]; // Uint8Array as array for JSON serialization
  timestamp: number;
  size: number;
  origin: 'A' | 'B';
  isStale?: boolean;
  isDeleted?: boolean;
}

export interface StoredSnapshot {
  id: string;
  data: number[]; // Uint8Array as array for JSON serialization
  timestamp: number;
  size: number;
}

