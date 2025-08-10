import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardSubtitle,
  IonCardContent,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonButton,
  IonSpinner,
  IonCheckbox,
  IonBadge,
  IonChip,
  AlertController,
  ToastController
} from '@ionic/angular/standalone';
import { Subscription } from 'rxjs';
import { addIcons } from 'ionicons';
import {
  bluetooth,
  bluetoothOutline,
  print,
  receipt,
  star,
  trash,
  addCircle,
  settings,
  informationCircle,
  time
} from 'ionicons/icons';

import { BluetoothService } from '../services/bluetooth.service';
import { BluetoothPrinter, ConnectionConfig } from '../interfaces/printer.interface';
  checkmark,
  checkmarkCircle,
  closeCircle,
  pulse,
  hourglass,
  radio,
  time
} from 'ionicons/icons';

import { BluetoothService } from '../services/bluetooth.service';
import { BluetoothPrinter, ConnectionConfig } from '../interfaces/printer.interface';

@Component({
  selector: 'app-tab1',
  templateUrl: 'tab1.page.html',
  styleUrls: ['tab1.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonButton,
    IonButtons,
    IonSpinner,
    IonCheckbox,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonBadge,
    IonChip,
    IonRow,
    IonCol
  ],
})
export class Tab1Page implements OnInit, OnDestroy {
  // Propiedades existentes
  connectedPrinters: BluetoothPrinter[] = [];
  availablePrinters: BluetoothPrinter[] = [];
  savedPrinters: BluetoothPrinter[] = [];
  isScanning = false;
  bluetoothSupported = false;

  // Nuevas propiedades para la gestión avanzada
  scannedDevicesCount = 0;
  searchFilters = {
    printerType: '',
    onlyPaired: false
  };

  selectedPrinterForTest = '';
  lastTestResult: {
    success: boolean;
    message: string;
    timestamp: Date;
  } | null = null;

  connectionConfig: ConnectionConfig = {
    savedPrinters: [],
    autoReconnect: true,
    connectionTimeout: 10000,
    retryAttempts: 3
  };

  private subscriptions: Subscription[] = [];

  constructor(
    private bluetoothService: BluetoothService,
    private alertController: AlertController,
    private toastController: ToastController,
    private actionSheetController: ActionSheetController
  ) {
    addIcons({
      bluetooth,
      bluetoothOutline,
      print,
      receipt,
      close,
      add,
      refresh,
      stop,
      link,
      unlink,
      star,
      bookmark,
      ellipsisVertical,
      informationCircle,
      search,
      checkmark,
      checkmarkCircle,
      closeCircle,
      pulse,
      hourglass,
      radio,
      time
    });
  }

  ngOnInit() {
    this.initializeComponent();
  }

  ngOnDestroy() {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  private initializeComponent() {
    // Verificar soporte Bluetooth
    this.bluetoothSupported = 'bluetooth' in navigator;

    // Cargar impresoras guardadas
    this.loadSavedPrinters();

    // Suscribirse a observables
    this.subscriptions.push(
      this.bluetoothService.getConnectedPrinters().subscribe((printers: BluetoothPrinter[]) => {
        this.connectedPrinters = printers;
        this.updateSavedPrintersStatus();
      }),

      this.bluetoothService.getAvailablePrinters().subscribe((printers: BluetoothPrinter[]) => {
        this.availablePrinters = printers.filter((p: BluetoothPrinter) =>
          !this.connectedPrinters.some(cp => cp.id === p.id)
        );
        this.scannedDevicesCount = this.availablePrinters.length;
        this.applyFilters();
      }),

      this.bluetoothService.isScanning$().subscribe((scanning: boolean) => {
        this.isScanning = scanning;
        if (!scanning) {
          this.scannedDevicesCount = this.availablePrinters.length;
        }
      }),

      this.bluetoothService.getConnectionConfig().subscribe((config: ConnectionConfig) => {
        this.connectionConfig = config;
        this.savedPrinters = config.savedPrinters || [];
      })
    );

    // Auto-conectar si está habilitado
    if (this.connectionConfig.autoReconnect) {
      this.connectAllSaved();
    }
  }

  async startScan() {
    if (!this.bluetoothSupported) {
      await this.showAlert(
        'Bluetooth no soportado',
        'Tu dispositivo no soporta Bluetooth o no está disponible.'
      );
      return;
    }

    try {
      await this.bluetoothService.startScan();
      await this.showToast('Escaneo completado', 'success');
    } catch (error) {
      console.error('Error escaneando:', error);
      await this.showAlert(
        'Error de escaneo',
        'No se pudo escanear dispositivos Bluetooth. ' +
        (error instanceof Error ? error.message : 'Error desconocido')
      );
    }
  }

  async connectToPrinter(printer: BluetoothPrinter) {
    try {
      await this.bluetoothService.connectToPrinter(printer);
      await this.showToast(`Conectado a ${printer.name}`, 'success');

      // Remover de disponibles ya que se conectó
      this.availablePrinters = this.availablePrinters.filter(p => p.id !== printer.id);

    } catch (error) {
      console.error('Error conectando:', error);
      await this.showAlert(
        'Error de conexión',
        `No se pudo conectar a ${printer.name}. ` +
        (error instanceof Error ? error.message : 'Error desconocido')
      );
    }
  }

  async disconnectPrinter(printerId: string) {
    const printer = this.connectedPrinters.find(p => p.id === printerId);
    if (!printer) return;

    const alert = await this.alertController.create({
      header: 'Desconectar',
      message: `¿Desconectar de ${printer.name}?`,
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Desconectar',
          handler: async () => {
            try {
              await this.bluetoothService.disconnectPrinter(printerId);
              await this.showToast(`Desconectado de ${printer.name}`, 'success');
            } catch (error) {
              console.error('Error desconectando:', error);
              await this.showAlert(
                'Error',
                'No se pudo desconectar la impresora'
              );
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async updateConnectionConfig() {
    try {
      await this.bluetoothService.updateConnectionConfig(this.connectionConfig);
      await this.showToast('Configuración actualizada', 'success');
    } catch (error) {
      console.error('Error actualizando configuración:', error);
      await this.showToast('Error al actualizar configuración', 'danger');
    }
  }

  // Nuevos métodos para gestión avanzada
  async stopScan() {
    try {
      await this.bluetoothService.stopScan();
      await this.showToast('Escaneo detenido', 'warning');
    } catch (error) {
      console.error('Error deteniendo escaneo:', error);
    }
  }

  applyFilters() {
    if (!this.searchFilters.printerType && !this.searchFilters.onlyPaired) {
      return; // No filters applied
    }

    this.availablePrinters = this.availablePrinters.filter(printer => {
      let matches = true;

      if (this.searchFilters.printerType) {
        matches = matches && printer.type === this.searchFilters.printerType;
      }

      if (this.searchFilters.onlyPaired) {
        matches = matches && this.isAlreadySaved(printer.id);
      }

      return matches;
    });
  }

  async loadSavedPrinters() {
    try {
      this.bluetoothService.getConnectionConfig().subscribe(config => {
        this.savedPrinters = config?.savedPrinters || [];
      });
    } catch (error) {
      console.error('Error cargando impresoras guardadas:', error);
    }
  }

  updateSavedPrintersStatus() {
    this.savedPrinters.forEach(saved => {
      const connected = this.connectedPrinters.find(c => c.id === saved.id);
      saved.isConnected = !!connected;
      if (connected) {
        saved.lastConnected = new Date();
      }
    });
  }

  isAlreadySaved(printerId: string): boolean {
    return this.savedPrinters.some(p => p.id === printerId);
  }

  async savePrinter(printer: BluetoothPrinter) {
    try {
      if (!this.isAlreadySaved(printer.id)) {
        const newSavedPrinter = { ...printer, isDefault: this.savedPrinters.length === 0 };
        this.savedPrinters.push(newSavedPrinter);
        this.connectionConfig.savedPrinters = this.savedPrinters;
        await this.bluetoothService.updateConnectionConfig(this.connectionConfig);
        await this.showToast(`${printer.name} guardada correctamente`, 'success');
      }
    } catch (error) {
      console.error('Error guardando impresora:', error);
      await this.showToast('Error al guardar impresora', 'danger');
    }
  }

  async setAsDefault(printerId: string) {
    try {
      this.savedPrinters.forEach(p => p.isDefault = p.id === printerId);
      this.connectionConfig.savedPrinters = this.savedPrinters;
      await this.bluetoothService.updateConnectionConfig(this.connectionConfig);

      const printer = this.savedPrinters.find(p => p.id === printerId);
      await this.showToast(`${printer?.name} establecida como predeterminada`, 'success');
    } catch (error) {
      console.error('Error estableciendo impresora por defecto:', error);
      await this.showToast('Error al establecer impresora por defecto', 'danger');
    }
  }

  async showPrinterOptions(printer: BluetoothPrinter) {
    const actionSheet = await this.actionSheetController.create({
      header: `Opciones para ${printer.name}`,
      buttons: [
        {
          text: printer.isConnected ? 'Desconectar' : 'Conectar',
          icon: printer.isConnected ? 'unlink' : 'link',
          handler: () => {
            if (printer.isConnected) {
              this.disconnectPrinter(printer.id);
            } else {
              this.connectToPrinter(printer);
            }
          }
        },
        {
          text: printer.isDefault ? 'Ya es predeterminada' : 'Establecer como predeterminada',
          icon: 'star',
          disabled: printer.isDefault,
          handler: () => {
            if (!printer.isDefault) {
              this.setAsDefault(printer.id);
            }
          }
        },
        {
          text: 'Eliminar',
          icon: 'trash',
          role: 'destructive',
          handler: () => {
            this.removeSavedPrinter(printer.id);
          }
        },
        {
          text: 'Cancelar',
          icon: 'close',
          role: 'cancel'
        }
      ]
    });

    await actionSheet.present();
  }

  async removeSavedPrinter(printerId: string) {
    const alert = await this.alertController.create({
      header: 'Eliminar impresora',
      message: '¿Estás seguro de que quieres eliminar esta impresora guardada?',
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: async () => {
            try {
              this.savedPrinters = this.savedPrinters.filter(p => p.id !== printerId);

              // Si era la predeterminada, establecer otra como predeterminada
              if (this.savedPrinters.length > 0 && !this.savedPrinters.some(p => p.isDefault)) {
                this.savedPrinters[0].isDefault = true;
              }

              this.connectionConfig.savedPrinters = this.savedPrinters;
              await this.bluetoothService.updateConnectionConfig(this.connectionConfig);
              await this.showToast('Impresora eliminada', 'success');
            } catch (error) {
              console.error('Error eliminando impresora:', error);
              await this.showToast('Error al eliminar impresora', 'danger');
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async connectAllSaved() {
    const disconnectedPrinters = this.savedPrinters.filter(p => !p.isConnected);

    for (const printer of disconnectedPrinters) {
      try {
        await this.connectToPrinter(printer);
        await new Promise(resolve => setTimeout(resolve, 1000)); // Esperar entre conexiones
      } catch (error) {
        console.error(`Error conectando ${printer.name}:`, error);
      }
    }
  }

  async disconnectAll() {
    const connectedPrinters = this.connectedPrinters.slice();

    for (const printer of connectedPrinters) {
      try {
        await this.disconnectPrinter(printer.id);
      } catch (error) {
        console.error(`Error desconectando ${printer.name}:`, error);
      }
    }
  }

  hasDisconnectedSavedPrinters(): boolean {
    return this.savedPrinters.some(p => !p.isConnected);
  }

  hasConnectedPrinters(): boolean {
    return this.connectedPrinters.length > 0;
  }

  getConnectedPrinters(): BluetoothPrinter[] {
    return this.connectedPrinters;
  }

  getSignalStrength(rssi?: number): string {
    if (!rssi) return 'Desconocida';

    if (rssi > -50) return 'Excelente';
    if (rssi > -60) return 'Buena';
    if (rssi > -70) return 'Regular';
    return 'Débil';
  }

  async showDeviceInfo(printer: BluetoothPrinter) {
    const alert = await this.alertController.create({
      header: 'Información del dispositivo',
      message: `
        <strong>Nombre:</strong> ${printer.name}<br>
        <strong>Tipo:</strong> ${printer.type}<br>
        <strong>Conexión:</strong> ${printer.connectionType}<br>
        <strong>ID:</strong> ${printer.id}<br>
        <strong>Estado:</strong> ${printer.isConnected ? 'Conectada' : 'Desconectada'}
      `,
      buttons: ['OK']
    });

    await alert.present();
  }

  canTestPrint(): boolean {
    return this.connectedPrinters.length > 0;
  }

  async testConnection() {
    const targetPrinter = this.getTestTargetPrinter();
    if (!targetPrinter) {
      await this.showAlert('Sin impresora', 'No hay impresora seleccionada para pruebas');
      return;
    }

    try {
      // Simular test de conexión
      const isConnected = await this.bluetoothService.testConnection(targetPrinter.id);

      this.lastTestResult = {
        success: isConnected,
        message: isConnected ?
          `Conexión exitosa con ${targetPrinter.name}` :
          `Fallo en la conexión con ${targetPrinter.name}`,
        timestamp: new Date()
      };

      await this.showToast(this.lastTestResult.message, isConnected ? 'success' : 'danger');
    } catch (error) {
      this.lastTestResult = {
        success: false,
        message: `Error en la prueba: ${error instanceof Error ? error.message : 'Error desconocido'}`,
        timestamp: new Date()
      };

      await this.showToast(this.lastTestResult.message, 'danger');
    }
  }

  private getTestTargetPrinter(): BluetoothPrinter | null {
    if (this.selectedPrinterForTest) {
      return this.connectedPrinters.find(p => p.id === this.selectedPrinterForTest) || null;
    }

    // Si no hay selección específica, usar la predeterminada o la primera conectada
    const defaultPrinter = this.connectedPrinters.find(p => p.isDefault);
    return defaultPrinter || this.connectedPrinters[0] || null;
  }

  async testPrint() {
    if (this.connectedPrinters.length === 0) {
      await this.showAlert('Sin impresoras', 'No hay impresoras conectadas');
      return;
    }

    const alert = await this.alertController.create({
      header: 'Seleccionar impresora',
      inputs: this.connectedPrinters.map(printer => ({
        name: 'printer',
        type: 'radio',
        label: `${printer.name} (${printer.type})`,
        value: printer.id
      })),
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Imprimir',
          handler: async (printerId) => {
            if (printerId) {
              await this.sendTestPrint(printerId);
            }
          }
        }
      ]
    });

    await alert.present();
  }

  private async sendTestPrint(printerId: string) {
    const printer = this.connectedPrinters.find(p => p.id === printerId);
    if (!printer) return;

    try {
      let testCommand = '';

      if (printer.type === 'ZEBRA') {
        // Comando ZPL de prueba
        testCommand = `
^XA
^LH30,30
^FO50,50
^ADN,36,20
^FDPRUEBA DE IMPRESION^FS
^FO50,100
^ADN,24,15
^FDImpresora: ${printer.name}^FS
^FO50,130
^ADN,24,15
^FDFecha: ${new Date().toLocaleString('es-ES')}^FS
^FO50,180
^B3N,Y,60,Y,N
^FD123456789^FS
^XZ
        `;
      } else {
        // Comando ESC/POS de prueba
        testCommand = `
\x1B\x40
\x1B\x61\x01
\x1B\x21\x10PRUEBA DE IMPRESION\x1B\x21\x00\n
\x1B\x61\x00
Impresora: ${printer.name}\n
Fecha: ${new Date().toLocaleString('es-ES')}\n
\n
\x1B\x61\x01
--- IMPRESION CORRECTA ---\n
\n\n
\x1D\x56\x42\x00
        `;
      }

      await this.bluetoothService.sendCommand(printerId, testCommand);
      await this.showToast('Página de prueba enviada', 'success');

    } catch (error) {
      console.error('Error en impresión de prueba:', error);
      await this.showAlert(
        'Error de impresión',
        'No se pudo enviar la página de prueba'
      );
    }
  }

  private async showAlert(header: string, message: string) {
    const alert = await this.alertController.create({
      header,
      message,
      buttons: ['OK']
    });
    await alert.present();
  }

  private async showToast(message: string, color: 'success' | 'warning' | 'danger' = 'success') {
    const toast = await this.toastController.create({
      message,
      duration: 2000,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}
