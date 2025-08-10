export interface StoreData {
  name: string;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  logo?: string;
  website?: string;
  slogan?: string;
}

export interface PrintSettings {
  defaultPrinter: string;
  paperSize: 'A4' | '80mm' | '58mm';
  copies: number;
  margins: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  quality: 'draft' | 'normal' | 'high';
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'auto';
  language: 'es' | 'en' | 'fr';
  autoConnect: boolean;
  notifications: boolean;
  analytics: boolean;
  debugMode: boolean;
}

export interface SystemInfo {
  browser: string;
  browserVersion: string;
  platform: string;
  userAgent: string;
  bluetoothSupport: boolean;
  appVersion: string;
  buildDate: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
}

export interface Configuration {
  store: StoreData;
  print: PrintSettings;
  app: AppSettings;
  system: SystemInfo;
}
