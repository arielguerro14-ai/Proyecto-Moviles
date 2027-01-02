export interface IClipboardPort {
  copyText(text: string): Promise<boolean>;
}

