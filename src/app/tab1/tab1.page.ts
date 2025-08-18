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
  time,
  checkmark,
  help,
  shield
} from 'ionicons/icons';

import { BluetoothService } from '../services/bluetooth.service';
import { PermissionService } from '../services/permission.service';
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
    IonSpinner,
    IonCheckbox,
    IonBadge,
    IonChip
  ]
})
export class Tab1Page implements OnInit, OnDestroy {
  connectedPrinters: BluetoothPrinter[] = [];
  connectionConfig: ConnectionConfig = {
    connectedPrinters: [],
    autoReconnect: true,
    connectionTimeout: 10000,
    retryAttempts: 3
  };

  isScanning = false;
  bluetoothSupported = false;

  private subscriptions: Subscription[] = [];

  constructor(
    private bluetoothService: BluetoothService,
    private permissionService: PermissionService,
    private alertController: AlertController,
    private toastController: ToastController
  ) {
    addIcons({
      bluetooth,
      bluetoothOutline,
      print,
      receipt,
      star,
      trash,
      addCircle,
      settings,
      informationCircle,
      time,
      checkmark,
      help,
      shield
    });
  }

  ngOnInit() {
    this.initializeComponent();
  }

  ngOnDestroy() {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  private initializeComponent() {
    // Verificar soporte de Bluetooth
    this.bluetoothSupported = 'bluetooth' in navigator;

    // Suscribirse a impresoras conectadas
    const connectedSub = this.bluetoothService.getConnectedPrinters().subscribe(
      printers => {
        this.connectedPrinters = printers;
        console.log('Impresoras conectadas actualizadas:', printers);
      }
    );
    this.subscriptions.push(connectedSub);

    // Suscribirse al estado de escaneo
    const scanningSub = this.bluetoothService.isScanning$().subscribe(
      scanning => {
        this.isScanning = scanning;
      }
    );
    this.subscriptions.push(scanningSub);

    // Suscribirse a configuración
    const configSub = this.bluetoothService.getConnectionConfig().subscribe(
      config => {
        this.connectionConfig = config;
      }
    );
    this.subscriptions.push(configSub);
  }

  async addNewPrinter() {
    if (!this.bluetoothSupported) {
      await this.showToast('Bluetooth no está disponible en este navegador', 'danger');
      return;
    }

    // Mostrar diálogo para seleccionar el tipo de impresora
    const alert = await this.alertController.create({
      header: '🖨️ Tipo de Impresora',
      message: 'Selecciona el tipo de impresora que vas a conectar para optimizar la configuración:',
      inputs: [
        {
          name: 'printerType',
          type: 'radio',
          label: '🧾 ESC/POS - Impresora de tickets térmica',
          value: 'ESCPOS',
          checked: true
        },
        {
          name: 'printerType',
          type: 'radio',
          label: '🏷️ ZEBRA - Impresora de etiquetas con códigos',
          value: 'ZEBRA'
        }
      ],
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: '🔍 Buscar y Conectar',
          handler: async (data) => {
            await this.searchAndConnectWithType(data);
          }
        }
      ]
    });

    await alert.present();
  }

  private async searchAndConnectWithType(selectedType: string) {
    try {
      const printer = await this.bluetoothService.searchAndConnectPrinter(selectedType as 'ZEBRA' | 'ESCPOS');
      const typeDescription = selectedType === 'ZEBRA' ? 'para etiquetas' : 'para tickets';
      await this.showToast(`🎉 ¡Impresora "${printer.name}" conectada exitosamente como ${selectedType} ${typeDescription}!`, 'success');
    } catch (error) {
      console.error('Error agregando impresora:', error);
      if (error instanceof Error && error.message.includes('User cancelled')) {
        await this.showToast('❌ Búsqueda cancelada por el usuario', 'warning');
      } else {
        await this.showToast('❌ Error al buscar o conectar impresora', 'danger');
      }
    }
  }

  async setAsDefault(printerId: string) {
    try {
      await this.bluetoothService.setDefaultPrinter(printerId);
      await this.showToast('⭐ Impresora marcada como por defecto', 'success');
    } catch (error) {
      console.error('Error estableciendo impresora por defecto:', error);
      await this.showToast('❌ Error estableciendo impresora por defecto', 'danger');
    }
  }

  async testPrinter(printerId: string) {
    const printer = this.connectedPrinters.find(p => p.id === printerId);
    if (!printer) {
      await this.showToast('Impresora no encontrada', 'danger');
      return;
    }

    try {
      // Generar comando de prueba básico
      let testCommand: string;
      if (printer.type === 'ZEBRA') {
        testCommand = `^XA
^FO50,50^A0N,50,50^FDPrueba de Impresion^FS
^FO50,120^A0N,30,30^FDImpresora: ${printer.name}^FS
^FO50,160^A0N,30,30^FDFecha: ${new Date().toLocaleString()}^FS
^XZ`;
      } else {
        testCommand = `
PRUEBA DE IMPRESIÓN
===================

Impresora: ${printer.name}
Tipo: ${printer.type}
Fecha: ${new Date().toLocaleString()}

¡Conexión exitosa!

`;
      }

      await this.bluetoothService.sendCommand(printer.id, testCommand);
      await this.showToast('Comando de prueba enviado', 'success');
    } catch (error) {
      console.error('Error enviando prueba:', error);
      await this.showToast('Error enviando comando de prueba', 'danger');
    }
  }

  async removePrinter(printerId: string) {
    const printer = this.connectedPrinters.find(p => p.id === printerId);
    if (!printer) return;

    const alert = await this.alertController.create({
      header: 'Confirmar eliminación',
      message: `¿Estás seguro de que quieres eliminar "${printer.name}"?`,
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
              await this.bluetoothService.removePrinter(printerId);
              await this.showToast('Impresora eliminada', 'success');
            } catch (error) {
              console.error('Error eliminando impresora:', error);
              await this.showToast('Error eliminando impresora', 'danger');
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async changePrinterType(printerId: string) {
    const printer = this.connectedPrinters.find(p => p.id === printerId);
    if (!printer) return;

    const alert = await this.alertController.create({
      header: '⚙️ Cambiar Tipo de Impresora',
      message: `Selecciona el nuevo tipo para "${printer.name}". Esta configuración se guardará automáticamente:`,
      inputs: [
        {
          name: 'printerType',
          type: 'radio',
          label: '🧾 ESC/POS - Para tickets, recibos y texto',
          value: 'ESCPOS',
          checked: printer.type === 'ESCPOS'
        },
        {
          name: 'printerType',
          type: 'radio',
          label: '🏷️ ZEBRA - Para etiquetas y códigos de barras',
          value: 'ZEBRA',
          checked: printer.type === 'ZEBRA'
        }
      ],
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: '✅ Cambiar Tipo',
          handler: async (data) => {
            if (data && data !== printer.type) {
              try {
                await this.bluetoothService.changePrinterType(printerId, data);
                await this.showToast(`✅ Tipo cambiado a ${data === 'ZEBRA' ? 'ZEBRA (Etiquetas)' : 'ESC/POS (Tickets)'}`, 'success');
              } catch (error) {
                console.error('Error cambiando tipo de impresora:', error);
                await this.showToast('❌ Error cambiando tipo de impresora', 'danger');
              }
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async updateConfig() {
    try {
      await this.bluetoothService.updateConnectionConfig(this.connectionConfig);
      await this.showToast('Configuración actualizada', 'success');
    } catch (error) {
      console.error('Error actualizando configuración:', error);
      await this.showToast('Error actualizando configuración', 'danger');
    }
  }

  async showPermissionHelp() {
    await this.permissionService.showPermissionHelp();
  }

  async checkPermissions() {
    const hasPermission = await this.permissionService.requestBluetoothPermission(
      'verificar el estado de las conexiones'
    );

    if (hasPermission) {
      await this.showToast('✅ Permisos de Bluetooth verificados', 'success');
    } else {
      await this.showToast('❌ Permisos de Bluetooth no otorgados', 'warning');
    }
  }

  private async showToast(message: string, color: string = 'primary') {
    const toast = await this.toastController.create({
      message,
      duration: 3000,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}
