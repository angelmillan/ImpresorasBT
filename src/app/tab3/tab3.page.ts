import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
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
  IonCardContent,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonButton,
  IonButtons,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonNote,
  IonAccordionGroup,
  IonAccordion,
  AlertController,
  ToastController
} from '@ionic/angular/standalone';
import { Subscription } from 'rxjs';
import { addIcons } from 'ionicons';
import {
  albums,
  settings,
  refresh,
  print,
  save,
  trash,
  warning
} from 'ionicons/icons';

import { LabelService } from '../services/label.service';
import { BluetoothService } from '../services/bluetooth.service';
import { BarcodeLabel } from '../interfaces/label.interface';
import { BluetoothPrinter } from '../interfaces/printer.interface';

@Component({
  selector: 'app-tab3',
  templateUrl: 'tab3.page.html',
  styleUrls: ['tab3.page.scss'],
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
    IonCardContent,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonButton,
    IonButtons,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonNote,
    IonAccordionGroup,
    IonAccordion
  ],
})
export class Tab3Page implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('barcodeCanvas', { static: false }) canvasRef!: ElementRef<HTMLCanvasElement>;

  selectedBarcodeType: BarcodeLabel['type'] = 'EAN13';

  labelData: BarcodeLabel = {
    id: '',
    code: '',
    type: 'EAN13',
    quantity: 1,
    size: {
      width: 60,
      height: 40,
      barcodeHeight: 60,
      fontSize: 12
    },
    position: {
      x: 0,
      y: 0,
      rotation: 0
    }
  };

  codeValidation = {
    valid: false,
    message: ''
  };

  supportedFormats = [
    { code: 'EAN8' as const, name: 'EAN-8', description: 'European Article Number 8 dígitos' },
    { code: 'EAN13' as const, name: 'EAN-13', description: 'European Article Number 13 dígitos' },
    { code: 'UPC' as const, name: 'UPC-A', description: 'Universal Product Code' },
    { code: 'CODE128' as const, name: 'Code 128', description: 'Código alfanumérico de alta densidad' },
    { code: 'CODE39' as const, name: 'Code 39', description: 'Código alfanumérico estándar' },
    { code: 'ITF14' as const, name: 'ITF-14', description: 'Interleaved 2 of 5 para cajas' }
  ];

  zebraPrinters: BluetoothPrinter[] = [];
  hasZebraPrinter = false;

  private subscriptions: Subscription[] = [];

  constructor(
    private labelService: LabelService,
    private bluetoothService: BluetoothService,
    private alertController: AlertController,
    private toastController: ToastController
  ) {
    addIcons({
      albums,
      settings,
      refresh,
      print,
      save,
      trash,
      warning
    });
  }

  ngOnInit() {
    this.initializeComponent();
  }

  ngAfterViewInit() {
    setTimeout(() => {
      this.updatePreview();
    }, 100);
  }

  ngOnDestroy() {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  private initializeComponent() {
    // Suscribirse a impresoras conectadas
    this.subscriptions.push(
      this.bluetoothService.getConnectedPrinters().subscribe((printers: BluetoothPrinter[]) => {
        this.zebraPrinters = printers.filter(p => p.type === 'ZEBRA');
        this.hasZebraPrinter = this.zebraPrinters.length > 0;
      })
    );

    // Cargar formatos soportados desde el servicio
    this.supportedFormats = this.labelService.getSupportedFormats();
  }

  onBarcodeTypeChange() {
    this.labelData.type = this.selectedBarcodeType;
    this.labelData.code = '';
    this.codeValidation = { valid: false, message: '' };
    
    // Limpiar el canvas si existe
    if (this.canvasRef) {
      const canvas = this.canvasRef.nativeElement;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  }

  validateCode() {
    if (!this.labelData.code) {
      this.codeValidation = { valid: false, message: 'Ingresa un código' };
      return;
    }

    const validation = this.labelService.validateCode(this.labelData.code, this.labelData.type);
    this.codeValidation = {
      valid: validation.valid,
      message: validation.message || (validation.valid ? 'Código válido ✓' : 'Código inválido')
    };

    if (this.codeValidation.valid) {
      setTimeout(() => {
        this.updatePreview();
      }, 100);
    }
  }

  getCodePlaceholder(): string {
    switch (this.selectedBarcodeType) {
      case 'EAN8': return 'Ej: 1234567';
      case 'EAN13': return 'Ej: 123456789012';
      case 'UPC': return 'Ej: 12345678901';
      case 'CODE128': return 'Ej: HELLO123';
      case 'CODE39': return 'Ej: ABC123';
      case 'ITF14': return 'Ej: 1234567890123';
      default: return 'Ingresa el código';
    }
  }

  async updatePreview() {
    if (!this.canvasRef || !this.labelData.code || !this.codeValidation.valid) {
      return;
    }

    try {
      const canvas = this.canvasRef.nativeElement;
      const preview = await this.labelService.generateBarcodePreview(this.labelData);

      // Crear imagen y dibujarla en el canvas
      const img = new Image();
      img.onload = () => {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          canvas.width = img.width;
          canvas.height = img.height;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
        }
      };
      img.src = preview;

    } catch (error) {
      console.error('Error generando vista previa:', error);
      this.showToast('Error generando vista previa', 'danger');
    }
  }

  async printLabel() {
    console.log('=== INICIANDO IMPRESIÓN DE ETIQUETA ===');
    
    if (!this.labelData.code || !this.codeValidation.valid) {
      console.warn('Código inválido:', this.labelData.code, 'Validación:', this.codeValidation);
      this.showToast('Por favor, ingresa un código válido', 'warning');
      return;
    }

    if (!this.hasZebraPrinter) {
      console.warn('No hay impresoras Zebra conectadas. Impresoras disponibles:', this.zebraPrinters);
      this.showToast('No hay impresoras Zebra conectadas. Ve al Tab 1 para conectar una impresora.', 'warning');
      return;
    }

    try {
      console.log('Datos de etiqueta:', this.labelData);
      
      // Crear etiqueta con el servicio
      const label = this.labelService.createLabel(
        this.labelData.code,
        this.labelData.type,
        this.labelData.text,
        this.labelData.description
      );

      // Actualizar propiedades
      label.quantity = this.labelData.quantity;
      label.size = { ...this.labelData.size };
      label.position = { ...this.labelData.position };

      console.log('Etiqueta creada:', label);
      console.log('Enviando a impresión...');

      await this.labelService.printLabel(label);
      
      console.log('✅ Impresión completada exitosamente');
      this.showToast(`${this.labelData.quantity} etiqueta(s) enviada(s) a impresión`, 'success');

    } catch (error) {
      console.error('❌ Error imprimiendo etiqueta:', error);

      // Mostrar mensaje específico según el tipo de error
      const errorMessage = error instanceof Error ? error.message : 'No se pudo imprimir la etiqueta';

      if (errorMessage.includes('conectada') || errorMessage.includes('Tab 1')) {
        this.showToast(errorMessage, 'warning');
      } else {
        await this.showAlert('Error de Impresión', errorMessage);
      }
    }
  }

  async saveAsTemplate() {
    if (!this.labelData.code || !this.codeValidation.valid) {
      this.showToast('Por favor, ingresa un código válido', 'warning');
      return;
    }

    const alert = await this.alertController.create({
      header: 'Guardar Plantilla',
      message: 'Ingresa un nombre para la plantilla',
      inputs: [
        {
          name: 'name',
          type: 'text',
          placeholder: 'Nombre de la plantilla'
        }
      ],
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Guardar',
          handler: async (data) => {
            if (data.name) {
              try {
                await this.labelService.saveTemplate({
                  name: data.name,
                  size: { ...this.labelData.size },
                  elements: [
                    {
                      type: 'BARCODE',
                      position: { ...this.labelData.position },
                      content: this.labelData.code
                    }
                  ]
                });
                this.showToast('Plantilla guardada correctamente', 'success');
              } catch (error) {
                console.error('Error guardando plantilla:', error);
                this.showToast('Error guardando plantilla', 'danger');
              }
            }
          }
        }
      ]
    });

    await alert.present();
  }

  clearLabel() {
    this.labelData = {
      id: '',
      code: '',
      type: this.selectedBarcodeType,
      quantity: 1,
      size: {
        width: 60,
        height: 40,
        barcodeHeight: 60,
        fontSize: 12
      },
      position: {
        x: 0,
        y: 0,
        rotation: 0
      }
    };
    this.codeValidation = { valid: false, message: '' };

    if (this.canvasRef) {
      const canvas = this.canvasRef.nativeElement;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  }

  async testPrint(printerId: string) {
    try {
      console.log('Iniciando impresión de prueba para:', printerId);
      
      const testLabel = this.labelService.createLabel(
        '123456789012',
        'EAN13',
        'TEST LABEL',
        'Etiqueta de prueba'
      );

      console.log('Etiqueta de prueba creada:', testLabel);
      await this.labelService.printLabel(testLabel, printerId, 1);
      this.showToast('Etiqueta de prueba enviada', 'success');

    } catch (error) {
      console.error('Error en impresión de prueba:', error);
      const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
      this.showToast(`Error en impresión de prueba: ${errorMessage}`, 'danger');
    }
  }

  async showTemplates() {
    // Aquí podrías implementar un modal con las plantillas guardadas
    this.showToast('Función de plantillas en desarrollo', 'warning');
  }

  async showSettings() {
    // Aquí podrías implementar un modal con configuraciones avanzadas
    this.showToast('Configuración avanzada en desarrollo', 'warning');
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
