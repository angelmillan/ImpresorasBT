import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { AlertController, ToastController } from '@ionic/angular/standalone';

declare let navigator: any;

export interface PermissionState {
  bluetooth: boolean;
  notifications: boolean;
  camera?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class PermissionService {
  private permissionState = new BehaviorSubject<PermissionState>({
    bluetooth: false,
    notifications: false,
    camera: false
  });

  constructor(
    private alertController: AlertController,
    private toastController: ToastController
  ) {
    this.initializePermissions();
  }

  private async initializePermissions() {
    await this.checkBluetoothPermission();
  }

  getPermissionState(): Observable<PermissionState> {
    return this.permissionState.asObservable();
  }

  async requestBluetoothPermission(actionDescription?: string): Promise<boolean> {
    const action = actionDescription || 'conectar con impresoras Bluetooth';

    // Mostrar diálogo de explicación al usuario
    const shouldProceed = await this.showPermissionDialog(
      'Permiso de Bluetooth',
      `Esta aplicación necesita acceso a Bluetooth para ${action}.`,
      'Esta función requiere que autorices el acceso a dispositivos Bluetooth cercanos.'
    );

    if (!shouldProceed) {
      await this.showToast('Permiso de Bluetooth denegado', 'warning');
      return false;
    }

    try {
      // Verificar si Bluetooth está disponible
      if (!('bluetooth' in navigator)) {
        await this.showPermissionError(
          'Bluetooth no disponible',
          'Tu navegador no soporta Web Bluetooth API. Usa Chrome, Edge o un navegador compatible.'
        );
        return false;
      }

      // Verificar estado del Bluetooth
      const available = await navigator.bluetooth.getAvailability();
      if (!available) {
        await this.showPermissionError(
          'Bluetooth desactivado',
          'Activa el Bluetooth en tu dispositivo para continuar.'
        );
        return false;
      }

      // Actualizar estado de permisos
      const currentState = this.permissionState.value;
      this.permissionState.next({
        ...currentState,
        bluetooth: true
      });

      await this.showToast('Permiso de Bluetooth autorizado', 'success');
      return true;

    } catch (error) {
      console.error('Error al solicitar permiso de Bluetooth:', error);

      let errorMessage = 'Error desconocido al solicitar permisos';
      if (error instanceof Error) {
        if (error.message.includes('User cancelled')) {
          errorMessage = 'Operación cancelada por el usuario';
        } else if (error.message.includes('not allowed')) {
          errorMessage = 'Permiso denegado por el navegador';
        } else {
          errorMessage = error.message;
        }
      }

      await this.showPermissionError('Error de permisos', errorMessage);
      return false;
    }
  }

  async requestPrintPermission(printerName: string, dataType: 'ticket' | 'etiqueta'): Promise<boolean> {
    const dataTypeText = dataType === 'ticket' ? 'ticket de compra' : 'etiqueta con código de barras';

    return await this.showPermissionDialog(
      'Confirmar Impresión',
      `¿Deseas enviar este ${dataTypeText} a la impresora "${printerName}"?`,
      'Los datos se enviarán a través de Bluetooth.',
      'Imprimir',
      'Cancelar'
    );
  }

  async requestConnectPermission(deviceName: string): Promise<boolean> {
    return await this.showPermissionDialog(
      'Conectar Impresora',
      `¿Deseas conectar con la impresora "${deviceName}"?`,
      'Esto establecerá una conexión Bluetooth persistente.',
      'Conectar',
      'Cancelar'
    );
  }

  private async checkBluetoothPermission(): Promise<boolean> {
    try {
      if ('bluetooth' in navigator) {
        const available = await navigator.bluetooth.getAvailability();
        const currentState = this.permissionState.value;
        this.permissionState.next({
          ...currentState,
          bluetooth: available
        });
        return available;
      }
      return false;
    } catch (error) {
      console.warn('Error verificando permisos de Bluetooth:', error);
      return false;
    }
  }

  private async showPermissionDialog(
    header: string,
    message: string,
    subText?: string,
    confirmText: string = 'Autorizar',
    cancelText: string = 'Denegar'
  ): Promise<boolean> {
    return new Promise(async (resolve) => {
      const alert = await this.alertController.create({
        header,
        message: subText ? `${message}\n\n${subText}` : message,
        buttons: [
          {
            text: cancelText,
            role: 'cancel',
            cssClass: 'secondary',
            handler: () => resolve(false)
          },
          {
            text: confirmText,
            handler: () => resolve(true)
          }
        ],
        backdropDismiss: false
      });

      await alert.present();
    });
  }

  private async showPermissionError(header: string, message: string): Promise<void> {
    const alert = await this.alertController.create({
      header,
      message,
      buttons: ['Entendido'],
      cssClass: 'error-alert'
    });

    await alert.present();
  }

  private async showToast(message: string, color: 'success' | 'warning' | 'danger' = 'success'): Promise<void> {
    const toast = await this.toastController.create({
      message,
      duration: 3000,
      color,
      position: 'bottom',
      buttons: [
        {
          text: '✕',
          role: 'cancel'
        }
      ]
    });

    await toast.present();
  }

  // Métodos de utilidad
  isBluetoothPermissionGranted(): boolean {
    return this.permissionState.value.bluetooth;
  }

  async revokeBluetoothPermission(): Promise<void> {
    const currentState = this.permissionState.value;
    this.permissionState.next({
      ...currentState,
      bluetooth: false
    });

    await this.showToast('Permisos de Bluetooth revocados', 'warning');
  }

  async showPermissionHelp(): Promise<void> {
    const alert = await this.alertController.create({
      header: 'Ayuda con Permisos',
      message: `
        <h4>🔐 Permisos necesarios:</h4>
        <ul>
          <li><strong>Bluetooth:</strong> Para conectar con impresoras</li>
          <li><strong>Ubicación:</strong> Requerido por el navegador para Bluetooth</li>
        </ul>

        <h4>📱 Cómo autorizar:</h4>
        <ol>
          <li>Haz clic en "Autorizar" cuando se solicite</li>
          <li>Selecciona tu impresora en la lista</li>
          <li>Confirma la conexión</li>
        </ol>

        <h4>🔧 Solución de problemas:</h4>
        <p>Si tienes problemas, verifica que:</p>
        <ul>
          <li>Bluetooth esté activado</li>
          <li>La impresora esté en modo de emparejamiento</li>
          <li>Uses un navegador compatible (Chrome/Edge)</li>
        </ul>
      `,
      buttons: ['Cerrar']
    });

    await alert.present();
  }
}
