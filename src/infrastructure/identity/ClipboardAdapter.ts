import type { IClipboardPort } from '../../ports/identity/IClipboardPort';

export interface ClipboardDriver {
  setStringAsync(text: string): Promise<boolean | void>;
}

interface NavigatorClipboardLike {
  clipboard?: {
    writeText?: (text: string) => Promise<void>;
  };
}

/**
 * Adaptador de portapapeles compatible con expo-clipboard (driver inyectado) y Clipboard Web.
 */
export class ClipboardAdapter implements IClipboardPort {
  constructor(private readonly driver?: ClipboardDriver) {}

  async copyText(text: string): Promise<boolean> {
    if (!text) {
      return false;
    }

    try {
      if (this.driver) {
        const result = await this.driver.setStringAsync(text);
        return result !== false;
      }

      const nav = (globalThis as { navigator?: NavigatorClipboardLike }).navigator;
      if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
        await nav.clipboard.writeText(text);
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }
}

export class InMemoryClipboardAdapter implements IClipboardPort {
  lastCopiedText: string | null = null;

  async copyText(text: string): Promise<boolean> {
    if (!text) {
      return false;
    }
    this.lastCopiedText = text;
    return true;
  }
}

