import { YjsUpdate } from '../types';

/**
 * Convert Uint8Array to base64 string
 */
function uint8ArrayToBase64(data: Uint8Array): string {
  // Convert to binary string in chunks to avoid stack overflow
  const chunkSize = 8192;
  let binaryString = '';
  for (let i = 0; i < data.length; i += chunkSize) {
    const chunk = data.slice(i, Math.min(i + chunkSize, data.length));
    binaryString += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binaryString);
}

/**
 * Convert Uint8Array to hex string
 */
function uint8ArrayToHex(data: Uint8Array): string {
  return Array.from(data)
    .map(b => b.toString(16).padStart(2, '0'))
    .join(' ');
}

/**
 * Format update data as human-readable JSON
 */
export function formatUpdateAsJSON(update: YjsUpdate): string {
  const data = {
    id: update.id,
    timestamp: new Date(update.timestamp).toISOString(),
    size: update.size,
    data: {
      bytes: Array.from(update.data),
      base64: uint8ArrayToBase64(update.data),
      hex: uint8ArrayToHex(update.data),
    },
  };
  
  return JSON.stringify(data, null, 2);
}

