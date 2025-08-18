import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { BluetoothService } from './bluetooth.service';
import { BarcodeLabel, LabelTemplate, LabelConfiguration, LabelSize, LabelPosition } from '../interfaces/label.interface';
import JsBarcode /* , { Options as jsBarcodeOptions } */ from 'jsbarcode';

//declare const JsBarcode: any;

@Injectable({
  providedIn: 'root'
})
export class LabelService {
  private labelTemplates = new BehaviorSubject<LabelTemplate[]>([]);
  private labelConfig = new BehaviorSubject<LabelConfiguration>(this.getDefaultConfig());
  private currentLabel = new BehaviorSubject<BarcodeLabel | null>(null);

  private readonly STORAGE_KEYS = {
    TEMPLATES: 'label_templates',
    CONFIG: 'label_config'
  };

  constructor(
    private storage: StorageService,
    private bluetooth: BluetoothService
  ) {
    this.loadTemplates();
    this.loadConfiguration();
  }

  // Observables
  getLabelTemplates(): Observable<LabelTemplate[]> {
    return this.labelTemplates.asObservable();
  }

  getLabelConfiguration(): Observable<LabelConfiguration> {
    return this.labelConfig.asObservable();
  }

  getCurrentLabel(): Observable<BarcodeLabel | null> {
    return this.currentLabel.asObservable();
  }

  // Gestión de etiquetas
  createLabel(
    code: string,
    type: BarcodeLabel['type'],
    text?: string,
    description?: string
  ): BarcodeLabel {
    const config = this.labelConfig.value;

    const label: BarcodeLabel = {
      id: this.generateId(),
      code: this.validateAndFormatCode(code, type),
      type,
      text,
      description,
      quantity: 1,
      size: { ...config.defaultSize },
      position: { ...config.defaultPosition }
    };

    this.currentLabel.next(label);
    return label;
  }

  updateLabel(updates: Partial<BarcodeLabel>): void {
    const current = this.currentLabel.value;
    if (current) {
      const updated = { ...current, ...updates };

      // Validar código si se ha cambiado
      if (updates.code || updates.type) {
        updated.code = this.validateAndFormatCode(updated.code, updated.type);
      }

      this.currentLabel.next(updated);
    }
  }

  clearLabel(): void {
    this.currentLabel.next(null);
  }

  // Impresión
  async printLabel(label?: BarcodeLabel, printerId?: string, copies?: number): Promise<void> {
    const labelToPrint = label || this.currentLabel.value;

    if (!labelToPrint) {
      throw new Error('No hay etiqueta para imprimir');
    }

    try {
      const zplCommand = this.generateZPLCommand(labelToPrint, copies);
      console.log('Comando ZPL generado:', zplCommand);

      if (printerId) {
        // Usar impresora específica
        await this.bluetooth.sendCommand(printerId, zplCommand, 'etiqueta');
      } else {
        // Buscar impresora Zebra conectada
        return new Promise((resolve, reject) => {
          this.bluetooth.getConnectedPrinters().subscribe({
            next: async (connectedPrinters) => {
              try {
                const zebraPrinters = connectedPrinters?.filter(p => p.type === 'ZEBRA' && p.isConnected) || [];
                console.log('Impresoras Zebra encontradas:', zebraPrinters);

                if (zebraPrinters.length === 0) {
                  reject(new Error('No hay impresoras Zebra conectadas. Ve al Tab 1 para conectar una impresora.'));
                  return;
                }

                // Usar la primera Zebra conectada (o la por defecto)
                const defaultZebra = zebraPrinters.find(p => p.isDefault) || zebraPrinters[0];
                console.log('Usando impresora Zebra:', defaultZebra.name);
                
                await this.bluetooth.sendCommand(defaultZebra.id, zplCommand, 'etiqueta');
                resolve();
              } catch (error) {
                reject(error);
              }
            },
            error: (error) => {
              reject(error);
            }
          });
        });
      }
    } catch (error) {
      console.error('Error imprimiendo etiqueta:', error);

      // Re-lanzar el error con mensaje mejorado si es necesario
      if (error instanceof Error) {
        throw error;
      } else {
        throw new Error('Error desconocido al imprimir etiqueta');
      }
    }
  }

  async printMultipleLabels(labels: BarcodeLabel[], printerId?: string): Promise<void> {
    for (const label of labels) {
      await this.printLabel(label, printerId, label.quantity);
    }
  }

  // Gestión de plantillas
  async saveTemplate(template: Omit<LabelTemplate, 'id'>): Promise<LabelTemplate> {
    const newTemplate: LabelTemplate = {
      ...template,
      id: this.generateId()
    };

    const templates = this.labelTemplates.value;
    templates.push(newTemplate);
    this.labelTemplates.next(templates);

    await this.saveTemplates();
    return newTemplate;
  }

  async updateTemplate(id: string, updates: Partial<LabelTemplate>): Promise<void> {
    const templates = this.labelTemplates.value;
    const index = templates.findIndex(t => t.id === id);

    if (index >= 0) {
      templates[index] = { ...templates[index], ...updates };
      this.labelTemplates.next(templates);
      await this.saveTemplates();
    }
  }

  async deleteTemplate(id: string): Promise<void> {
    const templates = this.labelTemplates.value;
    const filtered = templates.filter(t => t.id !== id);
    this.labelTemplates.next(filtered);
    await this.saveTemplates();
  }

  applyTemplate(templateId: string, code: string, type: BarcodeLabel['type']): void {
    const template = this.labelTemplates.value.find(t => t.id === templateId);

    if (template) {
      const label: BarcodeLabel = {
        id: this.generateId(),
        code: this.validateAndFormatCode(code, type),
        type,
        quantity: 1,
        size: { ...template.size },
        position: { ...template.elements[0]?.position || this.labelConfig.value.defaultPosition }
      };

      this.currentLabel.next(label);
    }
  }

  // Configuración
  async updateConfiguration(config: LabelConfiguration): Promise<void> {
    try {
      this.labelConfig.next(config);
      await this.storage.set(this.STORAGE_KEYS.CONFIG, config);
    } catch (error) {
      console.error('Error actualizando configuración de etiquetas:', error);
      throw error;
    }
  }

  // Validación de códigos
  private validateAndFormatCode(code: string, type: BarcodeLabel['type']): string {
    const cleaned = code.replace(/\D/g, ''); // Solo números

    switch (type) {
      case 'EAN8':
        if (cleaned.length !== 7 && cleaned.length !== 8) {
          throw new Error('EAN8 debe tener 7 u 8 dígitos');
        }
        return cleaned.length === 7 ? this.calculateEAN8CheckDigit(cleaned) : cleaned;

      case 'EAN13':
        if (cleaned.length !== 12 && cleaned.length !== 13) {
          throw new Error('EAN13 debe tener 12 o 13 dígitos');
        }
        return cleaned.length === 12 ? this.calculateEAN13CheckDigit(cleaned) : cleaned;

      case 'UPC':
        if (cleaned.length !== 11 && cleaned.length !== 12) {
          throw new Error('UPC debe tener 11 o 12 dígitos');
        }
        return cleaned.length === 11 ? this.calculateUPCCheckDigit(cleaned) : cleaned;

      case 'CODE128':
      case 'CODE39':
        return code.toUpperCase();

      case 'ITF14':
        if (cleaned.length !== 13 && cleaned.length !== 14) {
          throw new Error('ITF14 debe tener 13 o 14 dígitos');
        }
        return cleaned.length === 13 ? this.calculateITF14CheckDigit(cleaned) : cleaned;

      default:
        return code;
    }
  }

  private calculateEAN8CheckDigit(code: string): string {
    const digits = code.split('').map(d => parseInt(d));
    let sum = 0;

    for (let i = 0; i < digits.length; i++) {
      sum += digits[i] * (i % 2 === 0 ? 3 : 1);
    }

    const checkDigit = (10 - (sum % 10)) % 10;
    return code + checkDigit.toString();
  }

  private calculateEAN13CheckDigit(code: string): string {
    const digits = code.split('').map(d => parseInt(d));
    let sum = 0;

    for (let i = 0; i < digits.length; i++) {
      sum += digits[i] * (i % 2 === 0 ? 1 : 3);
    }

    const checkDigit = (10 - (sum % 10)) % 10;
    return code + checkDigit.toString();
  }

  private calculateUPCCheckDigit(code: string): string {
    const digits = code.split('').map(d => parseInt(d));
    let sum = 0;

    for (let i = 0; i < digits.length; i++) {
      sum += digits[i] * (i % 2 === 0 ? 3 : 1);
    }

    const checkDigit = (10 - (sum % 10)) % 10;
    return code + checkDigit.toString();
  }

  private calculateITF14CheckDigit(code: string): string {
    const digits = code.split('').map(d => parseInt(d));
    let sum = 0;

    for (let i = 0; i < digits.length; i++) {
      sum += digits[i] * (i % 2 === 0 ? 3 : 1);
    }

    const checkDigit = (10 - (sum % 10)) % 10;
    return code + checkDigit.toString();
  }

  // Generación ZPL
  private generateZPLCommand(label: BarcodeLabel, copies?: number): string {
    const qty = copies || label.quantity;

    let zpl = '^XA\n'; // Inicio etiqueta

    // Configurar origen
    zpl += `^LH${label.position.x},${label.position.y}\n`;

    // Rotar si es necesario
    if (label.position.rotation !== 0) {
      zpl += `^FWR\n`; // Rotar 90 grados (simplificado)
    }

    // Código de barras
    const barcodeType = this.getZPLBarcodeType(label.type);
    zpl += `^FO50,50\n`;
    zpl += `^BY3,2,${label.size.barcodeHeight}\n`;
    zpl += `^B${barcodeType}N,Y,${label.size.barcodeHeight},Y,N\n`;
    zpl += `^FD${label.code}^FS\n`;

    // Texto del código
    if (label.text || label.code) {
      const textY = 50 + label.size.barcodeHeight + 10;
      zpl += `^FO50,${textY}\n`;
      zpl += `^ADN,36,20\n`;
      zpl += `^FD${label.text || label.code}^FS\n`;
    }

    // Descripción
    if (label.description) {
      const descY = 50 + label.size.barcodeHeight + 60;
      zpl += `^FO50,${descY}\n`;
      zpl += `^ADN,24,15\n`;
      zpl += `^FD${label.description}^FS\n`;
    }

    // Cantidad de copias
    zpl += `^PQ${qty}\n`;

    zpl += '^XZ\n'; // Fin etiqueta

    return zpl;
  }

  private getZPLBarcodeType(type: BarcodeLabel['type']): string {
    switch (type) {
      case 'EAN8': return 'E8';
      case 'EAN13': return 'EN';
      case 'UPC': return 'UN';
      case 'CODE128': return 'CN';
      case 'CODE39': return '3N';
      case 'ITF14': return 'IN';
      default: return 'CN';
    }
  }

  // Previsualización
  generateBarcodePreview(label: BarcodeLabel): Promise<string> {
    return new Promise((resolve, reject) => {
      try {
        const canvas = document.createElement('canvas');

        // Configurar canvas según el tipo de código
        const options = this.getBarcodeOptions(label.type);

        JsBarcode(canvas, label.code, {
          format: label.type === 'EAN8' ? 'EAN8' :
                  label.type === 'EAN13' ? 'EAN13' :
                  label.type === 'UPC' ? 'UPC' :
                  label.type === 'CODE128' ? 'CODE128' :
                  label.type === 'CODE39' ? 'CODE39' : 'CODE128',
          width: 2,
          height: label.size.barcodeHeight,
          fontSize: label.size.fontSize,
          textAlign: 'center',
          textPosition: 'bottom',
          text: label.text || label.code,
          ...options
        });

        const dataUrl = canvas.toDataURL('image/png');
        resolve(dataUrl);

      } catch (error) {
        reject(error);
      }
    });
  }

  private getBarcodeOptions(type: BarcodeLabel['type']): any {
    switch (type) {
      case 'EAN8':
      case 'EAN13':
        return {
          displayValue: true,
          fontSize: 16,
          textMargin: 5
        };
      case 'UPC':
        return {
          displayValue: true,
          fontSize: 14,
          textMargin: 5
        };
      case 'CODE128':
        return {
          displayValue: true,
          fontSize: 14,
          textMargin: 5
        };
      case 'CODE39':
        return {
          displayValue: true,
          fontSize: 14,
          textMargin: 5
        };
      case 'ITF14':
        return {
          displayValue: true,
          fontSize: 16,
          textMargin: 5
        };
      default:
        return {};
    }
  }

  // Métodos privados
  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  private getDefaultConfig(): LabelConfiguration {
    return {
      defaultSize: {
        width: 300,
        height: 200,
        barcodeHeight: 60,
        fontSize: 12
      },
      defaultPosition: {
        x: 0,
        y: 0,
        rotation: 0
      },
      templates: []
    };
  }

  private async loadTemplates(): Promise<void> {
    try {
      const templates = await this.storage.get<LabelTemplate[]>(this.STORAGE_KEYS.TEMPLATES);
      if (templates) {
        this.labelTemplates.next(templates);
      }
    } catch (error) {
      console.error('Error cargando plantillas:', error);
    }
  }

  private async saveTemplates(): Promise<void> {
    try {
      await this.storage.set(this.STORAGE_KEYS.TEMPLATES, this.labelTemplates.value);
    } catch (error) {
      console.error('Error guardando plantillas:', error);
    }
  }

  private async loadConfiguration(): Promise<void> {
    try {
      const config = await this.storage.get<LabelConfiguration>(this.STORAGE_KEYS.CONFIG);
      if (config) {
        this.labelConfig.next(config);
      }
    } catch (error) {
      console.error('Error cargando configuración de etiquetas:', error);
    }
  }

  // Utilidades
  getSupportedFormats(): Array<{code: BarcodeLabel['type'], name: string, description: string}> {
    return [
      { code: 'EAN8', name: 'EAN-8', description: 'European Article Number 8 dígitos' },
      { code: 'EAN13', name: 'EAN-13', description: 'European Article Number 13 dígitos' },
      { code: 'UPC', name: 'UPC-A', description: 'Universal Product Code' },
      { code: 'CODE128', name: 'Code 128', description: 'Código alfanumérico de alta densidad' },
      { code: 'CODE39', name: 'Code 39', description: 'Código alfanumérico estándar' },
      { code: 'ITF14', name: 'ITF-14', description: 'Interleaved 2 of 5 para cajas' }
    ];
  }

  validateCode(code: string, type: BarcodeLabel['type']): { valid: boolean, message?: string } {
    try {
      this.validateAndFormatCode(code, type);
      return { valid: true };
    } catch (error) {
      return {
        valid: false,
        message: error instanceof Error ? error.message : 'Código inválido'
      };
    }
  }
}
