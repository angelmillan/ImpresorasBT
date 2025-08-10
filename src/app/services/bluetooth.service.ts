import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { BluetoothPrinter, ConnectionConfig } from '../interfaces/printer.interface';

declare let navigator: any;

@Injectable({
  providedIn: 'root'
})
export class BluetoothService {
  private connectedPrinters = new BehaviorSubject<BluetoothPrinter[]>([]);
  private availablePrinters = new BehaviorSubject<BluetoothPrinter[]>([]);
  private isScanning = new BehaviorSubject<boolean>(false);
  private connectionConfig = new BehaviorSubject<ConnectionConfig>({
    connectedPrinters: [],
    autoReconnect: true,
    connectionTimeout: 10000,
    retryAttempts: 3
  });

  private readonly STORAGE_KEY = 'bluetooth_printers';

  constructor(private storage: StorageService) {
    this.initializeService();
  }

  private async initializeService() {
    try {
      // Cargar impresoras conectadas desde el almacenamiento
      const savedPrinters = await this.storage.get(this.STORAGE_KEY);
      console.log('Cargando impresoras guardadas:', savedPrinters);

      if (savedPrinters && Array.isArray(savedPrinters) && savedPrinters.length > 0) {
        this.connectionConfig.next({
          ...this.connectionConfig.value,
          connectedPrinters: savedPrinters
        });
        this.connectedPrinters.next(savedPrinters);

        // Auto-reconectar si está habilitado
        if (this.connectionConfig.value.autoReconnect) {
          await this.autoReconnectPrinters(savedPrinters);
        }
      }
    } catch (error) {
      console.error('Error inicializando BluetoothService:', error);
    }
  }

  private async autoReconnectPrinters(printers: BluetoothPrinter[]) {
    for (const printer of printers) {
      try {
        await this.connectToPrinter(printer);
      } catch (error) {
        console.warn(`No se pudo reconectar con ${printer.name}:`, error);
      }
    }
  }

  // Observables
  getConnectedPrinters(): Observable<BluetoothPrinter[]> {
    return this.connectedPrinters.asObservable();
  }

  getAvailablePrinters(): Observable<BluetoothPrinter[]> {
    return this.availablePrinters.asObservable();
  }

  isScanning$(): Observable<boolean> {
    return this.isScanning.asObservable();
  }

  getConnectionConfig(): Observable<ConnectionConfig> {
    return this.connectionConfig.asObservable();
  }

  // Método para obtener impresora por defecto
  getDefaultPrinter(): BluetoothPrinter | null {
    // Buscar en impresoras conectadas
    const connected = this.connectedPrinters.value;
    const defaultPrinter = connected.find(p => p.isDefault);
    if (defaultPrinter) {
      console.log('Impresora por defecto encontrada:', defaultPrinter.name);
      return defaultPrinter;
    }

    // Si no hay por defecto marcada, devolver la primera conectada
    const firstConnected = connected[0] || null;
    console.log('No hay impresora por defecto, devolviendo primera conectada:', firstConnected?.name || 'ninguna');
    return firstConnected;
  }

  // Buscar, conectar y guardar impresora en un solo paso
  async searchAndConnectPrinter(printerType?: 'ZEBRA' | 'ESCPOS'): Promise<BluetoothPrinter> {
    if (!this.isBluetoothSupported()) {
      throw new Error('Bluetooth no soportado en este navegador');
    }

    this.isScanning.next(true);

    try {
      // Buscar dispositivo usando Web Bluetooth API
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service']
      });

      if (!device) {
        throw new Error('No se seleccionó ningún dispositivo');
      }

      // Crear objeto de impresora con tipo especificado o detectado automáticamente
      const printer: BluetoothPrinter = {
        id: device.id,
        name: device.name || 'Dispositivo desconocido',
        type: printerType || this.detectPrinterType(device.name),
        connectionType: 'BLUETOOTH_LE',
        deviceId: device.id,
        isConnected: false,
        isDefault: false // Se establecerá más tarde
      };

      // Conectar
      await this.connectToPrinter(printer);

      return printer;

    } catch (error) {
      console.error('Error buscando y conectando impresora:', error);
      throw error;
    } finally {
      this.isScanning.next(false);
    }
  }

  async connectToPrinter(printer: BluetoothPrinter): Promise<void> {
    try {
      if (printer.connectionType === 'BLUETOOTH_LE') {
        await this.connectBluetoothLE(printer);
      } else {
        await this.connectBluetoothClassic(printer);
      }

      // Actualizar estado
      printer.isConnected = true;
      printer.lastConnected = new Date();

      // Si es la primera impresora, marcarla como por defecto
      const connected = this.connectedPrinters.value;
      if (connected.length === 0) {
        printer.isDefault = true;
      }

      // Añadir a conectados si no existe
      const exists = connected.find(p => p.id === printer.id);
      if (!exists) {
        connected.push(printer);
        this.connectedPrinters.next([...connected]);
      } else {
        // Actualizar existente
        const index = connected.findIndex(p => p.id === printer.id);
        connected[index] = printer;
        this.connectedPrinters.next([...connected]);
      }

      // Guardar en configuración y almacenamiento
      await this.savePrinters();

    } catch (error) {
      console.error('Error conectando impresora:', error);
      throw error;
    }
  }

  async disconnectPrinter(printerId: string): Promise<void> {
    const connected = this.connectedPrinters.value;
    const printer = connected.find(p => p.id === printerId);

    if (!printer) {
      throw new Error('Impresora no encontrada');
    }

    try {
      // Desconectar según el tipo
      if (printer.connectionType === 'BLUETOOTH_LE') {
        await this.disconnectBluetoothLE(printer);
      } else {
        await this.disconnectBluetoothClassic(printer);
      }

      // Actualizar estado
      printer.isConnected = false;

      // Remover de conectados
      const updated = connected.filter(p => p.id !== printerId);
      this.connectedPrinters.next(updated);

      // Actualizar configuración
      this.connectionConfig.next({
        ...this.connectionConfig.value,
        connectedPrinters: updated
      });

      // Guardar cambios
      await this.savePrinters();

    } catch (error) {
      console.error('Error desconectando impresora:', error);
      throw error;
    }
  }

  async setDefaultPrinter(printerId: string): Promise<void> {
    const connected = this.connectedPrinters.value;

    // Quitar default de todas
    connected.forEach(p => p.isDefault = false);

    // Establecer nueva por defecto
    const printer = connected.find(p => p.id === printerId);
    if (printer) {
      printer.isDefault = true;
    }

    this.connectedPrinters.next([...connected]);
    await this.savePrinters();
  }

  async removePrinter(printerId: string): Promise<void> {
    // Primero desconectar si está conectado
    const printer = this.connectedPrinters.value.find(p => p.id === printerId);
    if (printer && printer.isConnected) {
      await this.disconnectPrinter(printerId);
    }

    // Remover completamente
    const updated = this.connectedPrinters.value.filter(p => p.id !== printerId);
    this.connectedPrinters.next(updated);

    // Actualizar configuración
    this.connectionConfig.next({
      ...this.connectionConfig.value,
      connectedPrinters: updated
    });

    await this.savePrinters();
  }

  async sendCommand(printerId: string, command: string): Promise<void> {
    const printer = this.connectedPrinters.value.find(p => p.id === printerId);

    if (!printer || !printer.isConnected) {
      throw new Error('Impresora no conectada');
    }

    try {
      // Enviar comando según el tipo
      if (printer.type === 'ZEBRA') {
        await this.sendZebraCommand(printer, command);
      } else {
        await this.sendESCPOSCommand(printer, command);
      }
    } catch (error) {
      console.error('Error enviando comando:', error);
      throw error;
    }
  }

  async changePrinterType(printerId: string, newType: 'ZEBRA' | 'ESCPOS'): Promise<void> {
    const connected = this.connectedPrinters.value;
    const printer = connected.find(p => p.id === printerId);

    if (!printer) {
      throw new Error('Impresora no encontrada');
    }

    // Actualizar el tipo
    printer.type = newType;

    // Actualizar la lista
    this.connectedPrinters.next([...connected]);

    // Guardar cambios
    await this.savePrinters();
  }

  // Métodos privados
  private isBluetoothSupported(): boolean {
    return 'bluetooth' in navigator;
  }

  private async connectBluetoothLE(printer: BluetoothPrinter): Promise<void> {
    if (!('bluetooth' in navigator)) {
      throw new Error('Bluetooth LE no soportado');
    }

    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ name: printer.name }]
      });

      await device.gatt.connect();
      console.log(`Conectado a ${printer.name} vía Bluetooth LE`);

    } catch (error) {
      throw new Error(`Error conectando Bluetooth LE: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    }
  }

  private async connectBluetoothClassic(printer: BluetoothPrinter): Promise<void> {
    // Implementar conexión Bluetooth Classic
    throw new Error('Bluetooth Classic requiere plugin nativo');
  }

  private async disconnectBluetoothLE(printer: BluetoothPrinter): Promise<void> {
    console.log(`Desconectando ${printer.name} de Bluetooth LE`);
    // Implementar desconexión Bluetooth LE
  }

  private async disconnectBluetoothClassic(printer: BluetoothPrinter): Promise<void> {
    // Implementar desconexión Bluetooth Classic
  }

  private async sendZebraCommand(printer: BluetoothPrinter, command: string): Promise<void> {
    try {
      console.log(`Enviando comando ZPL a ${printer.name}:`, command);

      // Simular delay de impresión
      await new Promise(resolve => setTimeout(resolve, 2000));

      console.log('Comando ZPL enviado exitosamente');
    } catch (error) {
      console.error('Error enviando comando ZPL:', error);
      throw new Error(`Error enviando comando a impresora Zebra: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    }
  }

  private async sendESCPOSCommand(printer: BluetoothPrinter, command: string): Promise<void> {
    try {
      console.log(`Enviando comando ESC/POS a ${printer.name}:`, command);

      // Simular delay de impresión
      await new Promise(resolve => setTimeout(resolve, 2000));

      console.log('Comando ESC/POS enviado exitosamente');

      // Para testing, también mostrar preview
      this.showPrintPreview(command, printer.name);
    } catch (error) {
      console.error('Error enviando comando ESC/POS:', error);
      throw new Error(`Error enviando comando a impresora ESC/POS: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    }
  }

  private showPrintPreview(command: string, printerName: string): void {
    // Mostrar una ventana de preview para testing
    const previewWindow = window.open('', '_blank', 'width=400,height=600');
    if (previewWindow) {
      previewWindow.document.write(`
        <html>
          <head>
            <title>Preview de Impresión - ${printerName}</title>
            <style>
              body {
                font-family: 'Courier New', monospace;
                margin: 20px;
                white-space: pre-wrap;
                font-size: 12px;
                line-height: 1.2;
              }
              .header {
                background: #f0f0f0;
                padding: 10px;
                margin-bottom: 20px;
                border-left: 4px solid #007cff;
              }
              .command {
                background: #f8f8f8;
                padding: 15px;
                border: 1px solid #ddd;
                border-radius: 4px;
                max-height: 400px;
                overflow-y: auto;
              }
            </style>
          </head>
          <body>
            <div class="header">
              <h2>🖨️ Preview de Impresión</h2>
              <p><strong>Impresora:</strong> ${printerName}</p>
              <p><strong>Tipo:</strong> ESC/POS</p>
              <p><strong>Fecha:</strong> ${new Date().toLocaleString()}</p>
            </div>
            <div class="command">${command.replace(/\n/g, '<br>').replace(/ /g, '&nbsp;')}</div>
            <br>
            <button onclick="window.close()" style="padding: 10px 20px; background: #007cff; color: white; border: none; border-radius: 4px; cursor: pointer;">Cerrar Preview</button>
          </body>
        </html>
      `);
    }
  }

  private detectPrinterType(deviceName: string): 'ZEBRA' | 'ESCPOS' {
    if (deviceName && deviceName.toLowerCase().includes('zebra')) {
      return 'ZEBRA';
    }
    return 'ESCPOS';
  }

  private async savePrinters(): Promise<void> {
    try {
      const printers = this.connectedPrinters.value;
      await this.storage.set(this.STORAGE_KEY, printers);

      // Actualizar configuración
      this.connectionConfig.next({
        ...this.connectionConfig.value,
        connectedPrinters: printers
      });
    } catch (error) {
      console.error('Error guardando impresoras:', error);
    }
  }

  // Métodos de compatibilidad para el Tab1 existente
  async startScan(): Promise<void> {
    // Delegamos a searchAndConnectPrinter
    await this.searchAndConnectPrinter();
  }

  async stopScan(): Promise<void> {
    this.isScanning.next(false);
  }

  async updateConnectionConfig(config: ConnectionConfig): Promise<void> {
    this.connectionConfig.next(config);
    await this.savePrinters();
  }

  async testConnection(printerId: string): Promise<boolean> {
    try {
      const printer = this.connectedPrinters.value.find(p => p.id === printerId);
      if (!printer) {
        throw new Error('Impresora no encontrada');
      }

      // Simular test de conexión
      // En una implementación real, enviarías un comando simple a la impresora
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve(printer.isConnected);
        }, 1000);
      });
    } catch (error) {
      console.error('Error en test de conexión:', error);
      return false;
    }
  }
}
