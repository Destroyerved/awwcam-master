export interface ReceiptData {
  storeName?: string;
  addressLine?: string;
  tagline?: string;
  timestamp?: string;
  txnNumber?: string;
  barcodeString?: string;
  itemDescription?: string;
}

export interface ReceiptChromeConfig {
  paperColor: string;
  inkColor: string;
  sideMarginPercent: number; // e.g. 0.06 (6%)
  headerHeightRatio: number;
  footerHeightRatio: number;
  tornEdgeDepthRatio: number;
}
