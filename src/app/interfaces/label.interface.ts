export interface BarcodeLabel {
  id: string;
  code: string;
  type: 'EAN8' | 'EAN13' | 'UPC' | 'CODE128' | 'CODE39' | 'ITF14';
  text?: string;
  description?: string;
  quantity: number;
  size: LabelSize;
  position: LabelPosition;
}

export interface LabelSize {
  width: number;
  height: number;
  barcodeHeight: number;
  fontSize: number;
}

export interface LabelPosition {
  x: number;
  y: number;
  rotation: 0 | 90 | 180 | 270;
}

export interface LabelTemplate {
  id: string;
  name: string;
  size: LabelSize;
  elements: LabelElement[];
}

export interface LabelElement {
  type: 'BARCODE' | 'TEXT' | 'IMAGE';
  position: LabelPosition;
  content: string;
  properties?: any;
}

export interface LabelConfiguration {
  defaultSize: LabelSize;
  defaultPosition: LabelPosition;
  templates: LabelTemplate[];
}
