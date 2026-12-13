import {
  compositeReceiptImage,
  ReceiptData,
  ReceiptChromeConfig,
} from '../receiptPaper';

export class ReceiptProcessor {
  public composite(
    sourceCanvas: HTMLCanvasElement,
    customData?: Partial<ReceiptData>,
    customConfig?: Partial<ReceiptChromeConfig>
  ): HTMLCanvasElement {
    return compositeReceiptImage(sourceCanvas, customData, customConfig);
  }
}
