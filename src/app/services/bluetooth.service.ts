import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { PermissionService } from './permission.service';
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

  constructor(
    private storage: StorageService,
    private permissionService: PermissionService
  ) {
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
    // No intentar reconectar automáticamente durante la inicialización
    // ya que navigator.bluetooth.requestDevice() requiere acción del usuario
    console.log('Auto-reconexión deshabilitada para cumplir con políticas de Bluetooth Web API');
    console.log(`Impresoras guardadas disponibles para reconexión manual: ${printers.map(p => p.name).join(', ')}`);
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

  // Método para obtener impresoras guardadas (sin conectar automáticamente)
  async getSavedPrinters(): Promise<BluetoothPrinter[]> {
    try {
      const saved = await this.storage.get(this.STORAGE_KEY);
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      console.error('Error cargando impresoras guardadas:', error);
      return [];
    }
  }

  // Buscar, conectar y guardar impresora en un solo paso
  async searchAndConnectPrinter(printerType?: 'ZEBRA' | 'ESCPOS'): Promise<BluetoothPrinter> {
    // Solicitar permisos de Bluetooth primero
    const hasPermission = await this.permissionService.requestBluetoothPermission(
      'buscar y conectar impresoras'
    );

    if (!hasPermission) {
      throw new Error('Permisos de Bluetooth denegados por el usuario');
    }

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

      // Solicitar confirmación para conectar con el dispositivo específico
      const shouldConnect = await this.permissionService.requestConnectPermission(
        device.name || 'Dispositivo desconocido'
      );

      if (!shouldConnect) {
        throw new Error('Conexión cancelada por el usuario');
      }

      // Crear objeto de impresora con tipo especificado o detectado automáticamente
      const printer: BluetoothPrinter = {
        id: device.id,
        name: device.name || 'Dispositivo desconocido',
        type: printerType || this.detectPrinterType(device.name),
        connectionType: 'BLUETOOTH_LE',
        deviceId: device.id,
        isConnected: false,
        isDefault: false, // Se establecerá más tarde
        bluetoothDevice: device // Almacenar referencia del dispositivo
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

  async sendCommand(printerId: string, command: string, dataType?: 'ticket' | 'etiqueta'): Promise<void> {
    const printer = this.connectedPrinters.value.find(p => p.id === printerId);

    if (!printer) {
      throw new Error('Impresora no encontrada. Reconecta la impresora desde el Tab 1.');
    }

    if (!printer.isConnected) {
      throw new Error(`La impresora ${printer.name} no está conectada. Reconecta la impresora desde el Tab 1.`);
    }

    // Solicitar permiso específico para imprimir
    if (dataType) {
      const hasPermission = await this.permissionService.requestPrintPermission(
        printer.name,
        dataType
      );

      if (!hasPermission) {
        throw new Error('Impresión cancelada por el usuario');
      }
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
      // Marcar como desconectada si hay error de comunicación
      printer.isConnected = false;
      this.connectedPrinters.next([...this.connectedPrinters.value]);
      await this.savePrinters();

      throw new Error(`Error de comunicación con ${printer.name}. Reconecta la impresora desde el Tab 1.`);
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
      let device = printer.bluetoothDevice;

      // Si no tenemos referencia del dispositivo, buscarlo
      if (!device) {
        device = await navigator.bluetooth.requestDevice({
          filters: [{ name: printer.name }],
          optionalServices: [
            'battery_service',
            'generic_access',
            'generic_attribute',
            '49535343-fe7d-4ae5-8fa9-9fafd205e455' // Servicio común para impresoras
          ]
        });
        // Almacenar referencia para uso futuro
        printer.bluetoothDevice = device;
      }

      // Conectar si no está conectado
      if (!device.gatt?.connected) {
        await device.gatt.connect();
      }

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

    if (printer.bluetoothDevice && printer.bluetoothDevice.gatt?.connected) {
      try {
        printer.bluetoothDevice.gatt.disconnect();
        console.log(`${printer.name} desconectado exitosamente`);
      } catch (error) {
        console.warn(`Error desconectando ${printer.name}:`, error);
      }
    }
  }

  private async disconnectBluetoothClassic(printer: BluetoothPrinter): Promise<void> {
    // Implementar desconexión Bluetooth Classic
  }

  private async sendCommandToCharacteristic(characteristic: any, command: string): Promise<void> {
    // Convertir comando a bytes
    const encoder = new TextEncoder();
    const data = encoder.encode(command);

    // Enviar datos en chunks para mayor compatibilidad (máximo 20 bytes por vez)
    const chunkSize = 20;
    for (let i = 0; i < data.length; i += chunkSize) {
      const chunk = data.slice(i, i + chunkSize);

      if (characteristic.properties.writeWithoutResponse) {
        await characteristic.writeValueWithoutResponse(chunk);
      } else if (characteristic.properties.write) {
        await characteristic.writeValue(chunk);
      } else {
        throw new Error('Característica no soporta escritura');
      }

      // Pequeño delay entre chunks
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }

  private async sendZebraCommand(printer: BluetoothPrinter, command: string): Promise<void> {
    try {
      console.log(`Enviando comando ZPL a ${printer.name}:`, command);

      if (!('bluetooth' in navigator)) {
        throw new Error('Bluetooth no soportado en este navegador');
      }

      let device = printer.bluetoothDevice;

      // Si no tenemos referencia del dispositivo, buscarlo
      if (!device) {
        // Usar acceptAllDevices para obtener acceso a todos los servicios
        device = await navigator.bluetooth.requestDevice({
          filters: [{ name: printer.name }],
          optionalServices: [] // Array vacío para permitir acceso a todos los servicios
        });
        // Almacenar referencia para uso futuro
        printer.bluetoothDevice = device;
      }

      if (!device.gatt) {
        throw new Error('GATT no disponible en el dispositivo');
      }

      // Conectar si no está conectado
      let server;
      if (!device.gatt.connected) {
        server = await device.gatt.connect();
      } else {
        server = device.gatt;
      }

      console.log('Conectado al dispositivo GATT');

      try {
        try {
        // Obtener todos los servicios disponibles del dispositivo
        const allServices = await server.getPrimaryServices();
        console.log('Servicios disponibles en el dispositivo:', allServices.map((s: any) => s.uuid));

        let sentSuccessfully = false;

        // Buscar directamente en todos los servicios disponibles
        for (const service of allServices) {
          if (sentSuccessfully) break;
          
          try {
            console.log(`Explorando servicio: ${service.uuid}`);
            const characteristics = await service.getCharacteristics();
            console.log(`Características encontradas en ${service.uuid}:`, characteristics.map((c: any) => ({
              uuid: c.uuid,
              write: c.properties.write,
              writeWithoutResponse: c.properties.writeWithoutResponse
            })));

            for (const char of characteristics) {
              if (sentSuccessfully) break;
              
              // Buscar característica que soporte escritura
              if (char.properties.write || char.properties.writeWithoutResponse) {
                try {
                  console.log(`✓ Enviando comando via ${char.uuid} (servicio: ${service.uuid})`);
                  await this.sendCommandToCharacteristic(char, command);
                  console.log(`✅ Comando ZPL enviado exitosamente via ${char.uuid}`);
                  sentSuccessfully = true;
                } catch (charError) {
                  console.warn(`❌ Error con característica ${char.uuid}:`, charError);
                }
              } else {
                console.log(`⏭️ Característica ${char.uuid} no soporta escritura`);
              }
            }
          } catch (serviceError) {
            console.warn(`❌ Error accediendo a servicio ${service.uuid}:`, serviceError);
          }
        }

        if (!sentSuccessfully) {
          throw new Error('No se encontró ninguna característica de escritura funcional en el dispositivo');
        }

      } catch (generalError) {
        console.error('Error general enviando comando ZPL:', generalError);
        throw generalError;
      }

      } catch (serviceError) {
        console.warn('Servicio específico no disponible, intentando método genérico:', serviceError);

        // Fallback: buscar cualquier característica de escritura
        const services = await server.getPrimaryServices();
        let sentSuccessfully = false;

        for (const service of services) {
          try {
            const characteristics = await service.getCharacteristics();
            for (const char of characteristics) {
              // Buscar característica que soporte escritura
              if ((char.properties.write || char.properties.writeWithoutResponse) && !sentSuccessfully) {
                console.log(`Intentando envío via característica: ${char.uuid}`);

                // Convertir comando a bytes
                const encoder = new TextEncoder();
                const data = encoder.encode(command);

                // Enviar datos en chunks para mayor compatibilidad
                const chunkSize = 20;
                for (let i = 0; i < data.length; i += chunkSize) {
                  const chunk = data.slice(i, i + chunkSize);

                  if (char.properties.writeWithoutResponse) {
                    await char.writeValueWithoutResponse(chunk);
                  } else {
                    await char.writeValueWithResponse(chunk);
                  }

                  // Pequeño delay entre chunks
                  await new Promise(resolve => setTimeout(resolve, 10));
                }

                sentSuccessfully = true;
                console.log('Comando ZPL enviado exitosamente via método genérico');
                break;
              }
            }
            if (sentSuccessfully) break;
          } catch (charError) {
            console.warn(`Error con característica del servicio ${service.uuid}:`, charError);
          }
        }

        if (!sentSuccessfully) {
          throw new Error('No se pudo encontrar una característica de escritura válida');
        }
      }

      console.log('Comando ZPL enviado exitosamente');

    } catch (error) {
      console.error('Error enviando comando ZPL:', error);
      throw new Error(`Error enviando comando a impresora Zebra: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    }
  }

  private async sendESCPOSCommand(printer: BluetoothPrinter, command: string): Promise<void> {
    try {
      console.log(`Enviando comando ESC/POS a ${printer.name}:`, command);

      if (!('bluetooth' in navigator)) {
        throw new Error('Bluetooth no soportado en este navegador');
      }

      let device = printer.bluetoothDevice;

      // Si no tenemos referencia del dispositivo, buscarlo
      if (!device) {
        // Usar acceptAllDevices para obtener acceso a todos los servicios
        device = await navigator.bluetooth.requestDevice({
          filters: [{ name: printer.name }],
          optionalServices: [] // Array vacío para permitir acceso a todos los servicios
        });
        // Almacenar referencia para uso futuro
        printer.bluetoothDevice = device;
      }

      if (!device.gatt) {
        throw new Error('GATT no disponible en el dispositivo');
      }

      // Conectar si no está conectado
      let server;
      if (!device.gatt.connected) {
        server = await device.gatt.connect();
      } else {
        server = device.gatt;
      }

      console.log('Conectado al dispositivo GATT');

      try {
        // Obtener todos los servicios disponibles del dispositivo
        const allServices = await server.getPrimaryServices();
        console.log('Servicios disponibles en el dispositivo:', allServices.map((s: any) => s.uuid));

        let sentSuccessfully = false;

        // Buscar directamente en todos los servicios disponibles
        for (const service of allServices) {
          if (sentSuccessfully) break;
          
          try {
            console.log(`Explorando servicio: ${service.uuid}`);
            const characteristics = await service.getCharacteristics();
            console.log(`Características encontradas en ${service.uuid}:`, characteristics.map((c: any) => ({
              uuid: c.uuid,
              write: c.properties.write,
              writeWithoutResponse: c.properties.writeWithoutResponse
            })));

            for (const char of characteristics) {
              if (sentSuccessfully) break;
              
              // Buscar característica que soporte escritura
              if (char.properties.write || char.properties.writeWithoutResponse) {
                try {
                  console.log(`✓ Enviando comando ESC/POS via ${char.uuid} (servicio: ${service.uuid})`);
                  await this.sendCommandToCharacteristic(char, command);
                  console.log(`✅ Comando ESC/POS enviado exitosamente via ${char.uuid}`);
                  sentSuccessfully = true;
                } catch (charError) {
                  console.warn(`❌ Error con característica ${char.uuid}:`, charError);
                }
              } else {
                console.log(`⏭️ Característica ${char.uuid} no soporta escritura`);
              }
            }
          } catch (serviceError) {
            console.warn(`❌ Error accediendo a servicio ${service.uuid}:`, serviceError);
          }
        }

        if (!sentSuccessfully) {
          throw new Error('No se encontró ninguna característica de escritura funcional en el dispositivo');
        }

      } catch (generalError) {
        console.error('Error general enviando comando ESC/POS:', generalError);
        throw generalError;
      }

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

      // Crear una copia sin la referencia del dispositivo Bluetooth para guardar
      const printersToSave = printers.map(printer => {
        const { bluetoothDevice, ...printerWithoutDevice } = printer;
        return printerWithoutDevice;
      });

      await this.storage.set(this.STORAGE_KEY, printersToSave);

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
