import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Reads a picked file into memory (documents are capped at 10 MB). */
export async function readFileBytes(uri: string): Promise<Uint8Array<ArrayBuffer>> {
  const buffer = Platform.OS === 'web' ? await (await fetch(uri)).arrayBuffer() : await new File(uri).arrayBuffer();
  return new Uint8Array(buffer);
}

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = await digest(CryptoDigestAlgorithm.SHA256, bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}
