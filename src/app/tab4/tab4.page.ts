import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  IonItem,
  IonLabel,
  IonInput,
  IonTextarea,
  IonSelect,
  IonSelectOption,
  IonCheckbox,
  IonButton,
  IonIcon,
  IonButtons,
  IonItemGroup,
  IonItemDivider,
  AlertController,
  ToastController,
  LoadingController,
  ActionSheetController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  download,
  cloudUpload,
  globe,
  desktop,
  bluetooth,
  bluetoothOutline,
  informationCircle,
  calendar,
  refresh,
  trash
} from 'ionicons/icons';
import { ConfigService } from '../services/config.service';
import { StorageService } from '../services/storage.service';
import { StoreData, PrintSettings, AppSettings, SystemInfo, Configuration } from '../interfaces/config.interface';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-tab4',
  templateUrl: 'tab4.page.html',
  styleUrls: ['tab4.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DatePipe,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonItem,
    IonLabel,
    IonInput,
    IonTextarea,
    IonSelect,
    IonSelectOption,
    IonCheckbox,
    IonButton,
    IonIcon,
    IonButtons,
    IonItemGroup,
    IonItemDivider
  ]
})
export class Tab4Page implements OnInit, OnDestroy {

  storeData: StoreData = {
    name: '',
    address: '',
    phone: '',
    email: '',
    taxId: '',
    website: '',
    slogan: ''
  };

  printSettings: PrintSettings = {
    defaultPrinter: '',
    paperSize: '80mm',
    copies: 1,
    quality: 'normal',
    margins: {
      top: 5,
      bottom: 5,
      left: 5,
      right: 5
    }
  };

  appSettings: AppSettings = {
    theme: 'auto',
    language: 'es',
    autoConnect: true,
    notifications: true,
    analytics: false,
    debugMode: false
  };

  systemInfo: SystemInfo = {
    browser: '',
    browserVersion: '',
    platform: '',
    userAgent: '',
    deviceType: 'desktop',
    bluetoothSupport: false,
    appVersion: '1.0.0',
    buildDate: new Date().toISOString()
  };

  private configSubscription?: Subscription;

  constructor(
    private configService: ConfigService,
    private storageService: StorageService,
    private alertController: AlertController,
    private toastController: ToastController,
    private loadingController: LoadingController,
    private actionSheetController: ActionSheetController
  ) {
    this.setupIcons();
  }

  ngOnInit() {
    this.loadConfiguration();
    this.detectSystemInfo();
    this.subscribeToConfigChanges();
  }

  ngOnDestroy() {
    if (this.configSubscription) {
      this.configSubscription.unsubscribe();
    }
  }

  private setupIcons() {
    addIcons({
      download,
      cloudUpload,
      globe,
      desktop,
      bluetooth,
      bluetoothOutline,
      informationCircle,
      calendar,
      refresh,
      trash
    });
  }

  private async loadConfiguration() {
    try {
      // Usar getConfiguration() en lugar de getConfig()
      this.configService.getConfiguration().subscribe(config => {
        this.storeData = { ...this.storeData, ...config.store };
        this.printSettings = { ...this.printSettings, ...config.print };
        this.appSettings = { ...this.appSettings, ...config.app };
        this.systemInfo = { ...this.systemInfo, ...config.system };
      });
    } catch (error) {
      console.error('Error cargando configuración:', error);
      this.showToast('Error al cargar la configuración', 'danger');
    }
  }

  private subscribeToConfigChanges() {
    this.configSubscription = this.configService.getConfiguration().subscribe((config: Configuration) => {
      if (config) {
        this.storeData = { ...this.storeData, ...config.store };
        this.printSettings = { ...this.printSettings, ...config.print };
        this.appSettings = { ...this.appSettings, ...config.app };
        this.systemInfo = { ...this.systemInfo, ...config.system };
      }
    });
  }

  private detectSystemInfo() {
    const userAgent = navigator.userAgent;

    // Detectar navegador
    if (userAgent.indexOf('Chrome') > -1) {
      this.systemInfo.browser = 'Chrome';
      const chromeVersion = userAgent.match(/Chrome\/(\d+)/);
      this.systemInfo.browserVersion = chromeVersion ? chromeVersion[1] : 'Desconocida';
    } else if (userAgent.indexOf('Firefox') > -1) {
      this.systemInfo.browser = 'Firefox';
      const firefoxVersion = userAgent.match(/Firefox\/(\d+)/);
      this.systemInfo.browserVersion = firefoxVersion ? firefoxVersion[1] : 'Desconocida';
    } else if (userAgent.indexOf('Safari') > -1) {
      this.systemInfo.browser = 'Safari';
      const safariVersion = userAgent.match(/Version\/(\d+)/);
      this.systemInfo.browserVersion = safariVersion ? safariVersion[1] : 'Desconocida';
    } else {
      this.systemInfo.browser = 'Desconocido';
      this.systemInfo.browserVersion = 'Desconocida';
    }

    // Detectar plataforma
    this.systemInfo.platform = navigator.platform;

    // Detectar tipo de dispositivo
    if (/Mobile|Android|iPhone|iPad/.test(userAgent)) {
      this.systemInfo.deviceType = 'mobile';
    } else if (/Tablet|iPad/.test(userAgent)) {
      this.systemInfo.deviceType = 'tablet';
    } else {
      this.systemInfo.deviceType = 'desktop';
    }

    // Detectar soporte Bluetooth
    this.systemInfo.bluetoothSupport = 'bluetooth' in navigator;

    // Fecha de compilación (simulada)
    this.systemInfo.buildDate = new Date().toISOString();
  }

  async saveStoreData() {
    try {
      await this.configService.updateStoreData(this.storeData);
      // No mostrar toast para cada cambio automático
    } catch (error) {
      console.error('Error guardando datos de la tienda:', error);
      this.showToast('Error al guardar los datos de la tienda', 'danger');
    }
  }

  async savePrintSettings() {
    try {
      await this.configService.updatePrintSettings(this.printSettings);
      // No mostrar toast para cada cambio automático
    } catch (error) {
      console.error('Error guardando configuración de impresión:', error);
      this.showToast('Error al guardar la configuración de impresión', 'danger');
    }
  }

  async saveAppSettings() {
    try {
      await this.configService.updateAppSettings(this.appSettings);

      // Aplicar cambios inmediatos si es necesario
      if (this.appSettings.theme !== 'auto') {
        document.body.classList.toggle('dark', this.appSettings.theme === 'dark');
      }

      // No mostrar toast para cada cambio automático
    } catch (error) {
      console.error('Error guardando configuración de la aplicación:', error);
      this.showToast('Error al guardar la configuración de la aplicación', 'danger');
    }
  }

  async exportConfig() {
    const loading = await this.loadingController.create({
      message: 'Exportando configuración...'
    });
    await loading.present();

    try {
      const configString = await this.configService.exportConfiguration();

      const blob = new Blob([configString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `impresoras-bt-config-${new Date().toISOString().split('T')[0]}.json`;
      a.click();

      URL.revokeObjectURL(url);

      this.showToast('Configuración exportada correctamente', 'success');
    } catch (error) {
      console.error('Error exportando configuración:', error);
      this.showToast('Error al exportar la configuración', 'danger');
    } finally {
      loading.dismiss();
    }
  }

  async importConfig() {
    const actionSheet = await this.actionSheetController.create({
      header: 'Importar Configuración',
      subHeader: 'Selecciona una opción',
      buttons: [
        {
          text: 'Seleccionar archivo',
          icon: 'document',
          handler: () => {
            this.selectConfigFile();
          }
        },
        {
          text: 'Pegar JSON',
          icon: 'clipboard',
          handler: () => {
            this.pasteConfigJSON();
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

  private selectConfigFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (event: any) => {
      const file = event.target.files[0];
      if (file) {
        this.processConfigFile(file);
      }
    };
    input.click();
  }

  private async processConfigFile(file: File) {
    const loading = await this.loadingController.create({
      message: 'Importando configuración...'
    });
    await loading.present();

    try {
      const text = await file.text();
      const config = JSON.parse(text);
      await this.applyImportedConfig(config);
    } catch (error) {
      console.error('Error procesando archivo de configuración:', error);
      this.showToast('Error al procesar el archivo de configuración', 'danger');
    } finally {
      loading.dismiss();
    }
  }

  private async pasteConfigJSON() {
    const alert = await this.alertController.create({
      header: 'Pegar Configuración JSON',
      inputs: [
        {
          name: 'configJson',
          type: 'textarea',
          placeholder: 'Pega aquí el JSON de configuración...'
        }
      ],
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Importar',
          handler: async (data) => {
            if (data.configJson.trim()) {
              try {
                const config = JSON.parse(data.configJson);
                await this.applyImportedConfig(config);
              } catch (error) {
                this.showToast('JSON inválido', 'danger');
              }
            }
          }
        }
      ]
    });

    await alert.present();
  }

  private async applyImportedConfig(config: any) {
    try {
      await this.configService.importConfiguration(JSON.stringify(config));
      await this.loadConfiguration();
      this.showToast('Configuración importada correctamente', 'success');
    } catch (error) {
      console.error('Error aplicando configuración importada:', error);
      this.showToast('Error al aplicar la configuración importada', 'danger');
    }
  }

  async resetConfig() {
    const alert = await this.alertController.create({
      header: 'Resetear Configuración',
      message: '¿Estás seguro de que quieres resetear toda la configuración a los valores por defecto?',
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Resetear',
          role: 'destructive',
          handler: async () => {
            const loading = await this.loadingController.create({
              message: 'Reseteando configuración...'
            });
            await loading.present();

            try {
              await this.configService.resetConfiguration();
              await this.loadConfiguration();
              this.showToast('Configuración reseteada correctamente', 'success');
            } catch (error) {
              console.error('Error reseteando configuración:', error);
              this.showToast('Error al resetear la configuración', 'danger');
            } finally {
              loading.dismiss();
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async clearAllData() {
    const alert = await this.alertController.create({
      header: 'Limpiar Todos los Datos',
      message: '⚠️ ATENCIÓN: Esto eliminará TODOS los datos incluyendo tickets, etiquetas, configuraciones y conexiones guardadas. Esta acción NO se puede deshacer.',
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Confirmar',
          role: 'destructive',
          handler: async () => {
            const secondAlert = await this.alertController.create({
              header: 'Confirmación Final',
              message: 'Escribe "ELIMINAR" para confirmar la eliminación de todos los datos:',
              inputs: [
                {
                  name: 'confirmation',
                  type: 'text',
                  placeholder: 'ELIMINAR'
                }
              ],
              buttons: [
                {
                  text: 'Cancelar',
                  role: 'cancel'
                },
                {
                  text: 'Eliminar Todo',
                  role: 'destructive',
                  handler: async (data) => {
                    if (data.confirmation === 'ELIMINAR') {
                      await this.performClearAllData();
                    } else {
                      this.showToast('Confirmación incorrecta', 'warning');
                    }
                  }
                }
              ]
            });
            await secondAlert.present();
          }
        }
      ]
    });

    await alert.present();
  }

  private async performClearAllData() {
    const loading = await this.loadingController.create({
      message: 'Eliminando todos los datos...'
    });
    await loading.present();

    try {
      await this.storageService.clear();
      await this.loadConfiguration();
      this.showToast('Todos los datos han sido eliminados', 'success');
    } catch (error) {
      console.error('Error eliminando todos los datos:', error);
      this.showToast('Error al eliminar los datos', 'danger');
    } finally {
      loading.dismiss();
    }
  }

  private async showToast(message: string, color: 'success' | 'warning' | 'danger' = 'success') {
    const toast = await this.toastController.create({
      message,
      duration: 3000,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}
