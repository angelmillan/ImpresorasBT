export interface BluetoothPrinter {
  id: string;
  name: string;
  type: 'ZEBRA' | 'ESCPOS';
  connectionType: 'BLUETOOTH_LE' | 'BLUETOOTH_CLASSIC';
  deviceId?: string;
  isConnected: boolean;
  isDefault: boolean;
  lastConnected?: Date;
  rssi?: number;
  bluetoothDevice?: any; // Referencia al dispositivo Bluetooth para reutilizar la conexión
}

export interface PrinterConfiguration {
  paperWidth: number;
  paperHeight: number;
  density: number;
  speed: number;
  orientation: 'portrait' | 'landscape';
  language: 'ZPL' | 'ESCPOS';
}

export interface ConnectionConfig {
  connectedPrinters: BluetoothPrinter[];
  autoReconnect: boolean;
  connectionTimeout: number;
  retryAttempts: number;
}
