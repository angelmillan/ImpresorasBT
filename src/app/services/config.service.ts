import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { Configuration, StoreData, PrintSettings, AppSettings, SystemInfo } from '../interfaces/config.interface';
import { Device } from '@capacitor/device';

@Injectable({
  providedIn: 'root'
})
export class ConfigService {
  private configuration = new BehaviorSubject<Configuration>({
    store: this.getDefaultStoreData(),
    print: this.getDefaultPrintSettings(),
    app: this.getDefaultAppSettings(),
    system: this.getDefaultSystemInfo()
  });

  private readonly STORAGE_KEYS = {
    STORE: 'store_data',
    PRINT: 'print_settings',
    APP: 'app_settings'
  };

  constructor(private storage: StorageService) {
    this.loadConfiguration();
    this.updateSystemInfo();
  }

  // Observables
  getConfiguration(): Observable<Configuration> {
    return this.configuration.asObservable();
  }

  getStoreData(): Observable<StoreData> {
    return new Observable(observer => {
      this.configuration.subscribe(config => {
        observer.next(config.store);
      });
    });
  }

  getPrintSettings(): Observable<PrintSettings> {
    return new Observable(observer => {
      this.configuration.subscribe(config => {
        observer.next(config.print);
      });
    });
  }

  getAppSettings(): Observable<AppSettings> {
    return new Observable(observer => {
      this.configuration.subscribe(config => {
        observer.next(config.app);
      });
    });
  }

  getSystemInfo(): Observable<SystemInfo> {
    return new Observable(observer => {
      this.configuration.subscribe(config => {
        observer.next(config.system);
      });
    });
  }

  // Métodos de actualización
  async updateStoreData(storeData: StoreData): Promise<void> {
    try {
      const currentConfig = this.configuration.value;
      const updatedConfig = {
        ...currentConfig,
        store: storeData
      };

      this.configuration.next(updatedConfig);
      await this.storage.set(this.STORAGE_KEYS.STORE, storeData);
    } catch (error) {
      console.error('Error actualizando datos de tienda:', error);
      throw error;
    }
  }

  async updatePrintSettings(printSettings: PrintSettings): Promise<void> {
    try {
      const currentConfig = this.configuration.value;
      const updatedConfig = {
        ...currentConfig,
        print: printSettings
      };

      this.configuration.next(updatedConfig);
      await this.storage.set(this.STORAGE_KEYS.PRINT, printSettings);
    } catch (error) {
      console.error('Error actualizando configuración de impresión:', error);
      throw error;
    }
  }

  async updateAppSettings(appSettings: AppSettings): Promise<void> {
    try {
      const currentConfig = this.configuration.value;
      const updatedConfig = {
        ...currentConfig,
        app: appSettings
      };

      this.configuration.next(updatedConfig);
      await this.storage.set(this.STORAGE_KEYS.APP, appSettings);
    } catch (error) {
      console.error('Error actualizando configuración de app:', error);
      throw error;
    }
  }

  // Métodos de configuración por defecto
  private getDefaultStoreData(): StoreData {
    return {
      name: 'Mi Tienda',
      address: 'Dirección de la tienda',
      phone: '+34 000 000 000',
      email: 'info@mitienda.com',
      taxId: 'B00000000',
      logo: '',
      website: 'www.mitienda.com',
      slogan: 'Tu tienda de confianza'
    };
  }

  private getDefaultPrintSettings(): PrintSettings {
    return {
      defaultPrinter: '',
      paperSize: '80mm',
      copies: 1,
      margins: {
        top: 5,
        bottom: 5,
        left: 5,
        right: 5
      },
      quality: 'normal'
    };
  }

  private getDefaultAppSettings(): AppSettings {
    return {
      theme: 'auto',
      language: 'es',
      autoConnect: true,
      notifications: true,
      analytics: false,
      debugMode: false
    };
  }

  private getDefaultSystemInfo(): SystemInfo {
    return {
      browser: 'Unknown',
      browserVersion: 'Unknown',
      platform: 'Unknown',
      userAgent: navigator.userAgent,
      bluetoothSupport: 'bluetooth' in navigator,
      appVersion: '1.0.0',
      buildDate: new Date().toISOString(),
      deviceType: this.detectDeviceType()
    };
  }

  // Métodos privados
  private async loadConfiguration(): Promise<void> {
    try {
      const [storeData, printSettings, appSettings] = await Promise.all([
        this.storage.get<StoreData>(this.STORAGE_KEYS.STORE),
        this.storage.get<PrintSettings>(this.STORAGE_KEYS.PRINT),
        this.storage.get<AppSettings>(this.STORAGE_KEYS.APP)
      ]);

      const currentConfig = this.configuration.value;

      this.configuration.next({
        ...currentConfig,
        store: storeData || currentConfig.store,
        print: printSettings || currentConfig.print,
        app: appSettings || currentConfig.app
      });

    } catch (error) {
      console.error('Error cargando configuración:', error);
    }
  }

  private async updateSystemInfo(): Promise<void> {
    try {
      const deviceInfo = await Device.getInfo();
      const batteryInfo = await Device.getBatteryInfo();

      const systemInfo: SystemInfo = {
        browser: this.detectBrowser(),
        browserVersion: this.detectBrowserVersion(),
        platform: deviceInfo.platform,
        userAgent: navigator.userAgent,
        bluetoothSupport: 'bluetooth' in navigator,
        appVersion: '1.0.0',
        buildDate: new Date().toISOString(),
        deviceType: this.detectDeviceType()
      };

      const currentConfig = this.configuration.value;
      this.configuration.next({
        ...currentConfig,
        system: systemInfo
      });

    } catch (error) {
      console.error('Error actualizando información del sistema:', error);
    }
  }

  private detectBrowser(): string {
    const userAgent = navigator.userAgent;

    if (userAgent.includes('Chrome')) return 'Chrome';
    if (userAgent.includes('Firefox')) return 'Firefox';
    if (userAgent.includes('Safari')) return 'Safari';
    if (userAgent.includes('Edge')) return 'Edge';
    if (userAgent.includes('Opera')) return 'Opera';

    return 'Unknown';
  }

  private detectBrowserVersion(): string {
    const userAgent = navigator.userAgent;
    const browser = this.detectBrowser();

    switch (browser) {
      case 'Chrome':
        const chromeMatch = userAgent.match(/Chrome\/(\d+)/);
        return chromeMatch ? chromeMatch[1] : 'Unknown';
      case 'Firefox':
        const firefoxMatch = userAgent.match(/Firefox\/(\d+)/);
        return firefoxMatch ? firefoxMatch[1] : 'Unknown';
      case 'Safari':
        const safariMatch = userAgent.match(/Version\/(\d+)/);
        return safariMatch ? safariMatch[1] : 'Unknown';
      default:
        return 'Unknown';
    }
  }

  private detectDeviceType(): 'mobile' | 'tablet' | 'desktop' {
    const userAgent = navigator.userAgent;

    if (/Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent)) {
      if (/iPad/i.test(userAgent) || (window.innerWidth >= 768 && window.innerWidth <= 1024)) {
        return 'tablet';
      }
      return 'mobile';
    }

    return 'desktop';
  }

  // Métodos de exportación/importación
  async exportConfiguration(): Promise<string> {
    try {
      const config = this.configuration.value;
      return JSON.stringify(config, null, 2);
    } catch (error) {
      console.error('Error exportando configuración:', error);
      throw error;
    }
  }

  async importConfiguration(configJson: string): Promise<void> {
    try {
      const config: Configuration = JSON.parse(configJson);

      // Validar estructura de configuración
      if (!this.isValidConfiguration(config)) {
        throw new Error('Configuración inválida');
      }

      // Actualizar cada sección
      await this.updateStoreData(config.store);
      await this.updatePrintSettings(config.print);
      await this.updateAppSettings(config.app);

    } catch (error) {
      console.error('Error importando configuración:', error);
      throw error;
    }
  }

  private isValidConfiguration(config: any): config is Configuration {
    return (
      config &&
      typeof config === 'object' &&
      config.store &&
      config.print &&
      config.app &&
      typeof config.store.name === 'string' &&
      typeof config.print.paperSize === 'string' &&
      typeof config.app.theme === 'string'
    );
  }

  async resetConfiguration(): Promise<void> {
    try {
      const defaultConfig = {
        store: this.getDefaultStoreData(),
        print: this.getDefaultPrintSettings(),
        app: this.getDefaultAppSettings(),
        system: this.configuration.value.system
      };

      this.configuration.next(defaultConfig);

      await Promise.all([
        this.storage.set(this.STORAGE_KEYS.STORE, defaultConfig.store),
        this.storage.set(this.STORAGE_KEYS.PRINT, defaultConfig.print),
        this.storage.set(this.STORAGE_KEYS.APP, defaultConfig.app)
      ]);

    } catch (error) {
      console.error('Error reseteando configuración:', error);
      throw error;
    }
  }
}
