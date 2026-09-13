import { compositeReceiptImage, ReceiptChromeOptions } from '../receiptPaper';

export class ReceiptProcessor {
  public composite(sourceCanvas: HTMLCanvasElement, options?: ReceiptChromeOptions): HTMLCanvasElement {
    return compositeReceiptImage(sourceCanvas, options);
  }
}
