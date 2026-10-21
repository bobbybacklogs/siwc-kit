import type { CredentialEncryption } from './index.js';

/** Structural interface: importing the kit does not require loading Electron. */
export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(value: string): Uint8Array;
  decryptString(value: Buffer): string;
  getSelectedStorageBackend(): string;
}

/** Call after app.whenReady(), in the main process. Refuses Linux basic_text. */
export function createElectronEncryption(
  storage: SafeStorageLike,
  isReady: () => boolean,
  platform: NodeJS.Platform = process.platform,
): CredentialEncryption {
  const isAvailable = () => isReady() && storage.isEncryptionAvailable() &&
    (platform !== 'linux' || ['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'].includes(storage.getSelectedStorageBackend()));
  const requireAvailable = () => {
    if (!isAvailable()) throw new Error('OS credential encryption is unavailable.');
  };
  return {
    id: 'electron-safe-storage-v1',
    isAvailable,
    encrypt(value) { requireAvailable(); return storage.encryptString(value); },
    decrypt(value) { requireAvailable(); return storage.decryptString(Buffer.from(value)); },
  };
}
