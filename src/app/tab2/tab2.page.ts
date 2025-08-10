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
  IonItemSliding,
  IonItemOptions,
  IonItemOption,
  IonLabel,
  IonIcon,
  IonButton,
  IonButtons,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonNote,
  AlertController,
  ToastController,
  ModalController
} from '@ionic/angular/standalone';
import { Subscription } from 'rxjs';
import { addIcons } from 'ionicons';
import {
  trash,
  time,
  add,
  eye,
  print,
  checkmark,
  create,
  receipt,
  cash,
  bluetooth
} from 'ionicons/icons';

import { TicketService } from '../services/ticket.service';
import { BluetoothService } from '../services/bluetooth.service';
import { Ticket, TicketItem, TicketConfiguration } from '../interfaces/ticket.interface';
import { BluetoothPrinter } from '../interfaces/printer.interface';

@Component({
  selector: 'app-tab2',
  templateUrl: 'tab2.page.html',
  styleUrls: ['tab2.page.scss'],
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
    IonItemSliding,
    IonItemOptions,
    IonItemOption,
    IonLabel,
    IonIcon,
    IonButton,
    IonButtons,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonNote
  ]
})
export class Tab2Page implements OnInit, OnDestroy {
  currentTicket: Ticket = this.createEmptyTicket();
  ticketConfig: TicketConfiguration = {
    showLogo: true,
    showDate: true,
    showTime: true,
    showTax: true,
    paperWidth: 48,
    fontSize: 12
  };

  newItem = {
    name: '',
    price: 0,
    quantity: 1,
    category: ''
  };

  todayStats = {
    ticketCount: 0,
    totalAmount: 0
  };

  connectedPrinters: BluetoothPrinter[] = [];
  defaultPrinter: BluetoothPrinter | null = null;

  private subscriptions: Subscription[] = [];

  get hasPrinterConnected(): boolean {
    return this.connectedPrinters.length > 0;
  }

  get canPrint(): boolean {
    return this.currentTicket.items.length > 0 && this.hasPrinterConnected;
  }

  constructor(
    private ticketService: TicketService,
    private bluetoothService: BluetoothService,
    private alertController: AlertController,
    private toastController: ToastController,
    private modalController: ModalController
  ) {
    addIcons({
      trash,
      time,
      add,
      eye,
      print,
      checkmark,
      create,
      receipt,
      cash,
      bluetooth
    });
  }

  ngOnInit() {
    this.initializeComponent();
  }

  ngOnDestroy() {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  private initializeComponent() {
    // Suscribirse al ticket actual
    this.subscriptions.push(
      this.ticketService.getCurrentTicket().subscribe((ticket: Ticket) => {
        this.currentTicket = ticket;
      }),

      this.ticketService.getTicketConfiguration().subscribe((config: TicketConfiguration) => {
        this.ticketConfig = config;
      }),

      // Suscribirse a impresoras conectadas
      this.bluetoothService.getConnectedPrinters().subscribe((printers: BluetoothPrinter[]) => {
        this.connectedPrinters = printers;
        this.updateDefaultPrinter();
      }),

      // Suscribirse a cambios en la configuración (impresoras guardadas)
      this.bluetoothService.getConnectionConfig().subscribe(() => {
        this.updateDefaultPrinter();
      })
    );

    // Cargar estadísticas del día
    this.loadTodayStats();
  }

  private updateDefaultPrinter() {
    const newDefaultPrinter = this.bluetoothService.getDefaultPrinter();
    console.log('Actualizando impresora por defecto:', newDefaultPrinter);
    this.defaultPrinter = newDefaultPrinter;
  }

  addProductToTicket() {
    if (!this.newItem.name || !this.newItem.price || !this.newItem.quantity) {
      this.showToast('Por favor, completa todos los campos requeridos', 'warning');
      return;
    }

    try {
      this.ticketService.addItem({
        name: this.newItem.name,
        price: this.newItem.price,
        quantity: this.newItem.quantity,
        category: this.newItem.category || undefined
      });

      // Limpiar formulario
      this.newItem = {
        name: '',
        price: 0,
        quantity: 1,
        category: ''
      };

      this.showToast('Producto añadido al ticket', 'success');

    } catch (error) {
      console.error('Error añadiendo producto:', error);
      this.showToast('Error añadiendo producto', 'danger');
    }
  }

  async editItem(item: TicketItem) {
    const alert = await this.alertController.create({
      header: 'Editar Producto',
      message: item.name,
      inputs: [
        {
          name: 'name',
          type: 'text',
          placeholder: 'Nombre',
          value: item.name
        },
        {
          name: 'price',
          type: 'number',
          placeholder: 'Precio',
          value: item.price.toString()
        },
        {
          name: 'quantity',
          type: 'number',
          placeholder: 'Cantidad',
          value: item.quantity.toString()
        },
        {
          name: 'category',
          type: 'text',
          placeholder: 'Categoría',
          value: item.category || ''
        }
      ],
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Guardar',
          handler: (data) => {
            try {
              this.ticketService.updateItem(item.id, {
                name: data.name,
                price: parseFloat(data.price),
                quantity: parseInt(data.quantity),
                category: data.category || undefined
              });
              this.showToast('Producto actualizado', 'success');
            } catch (error) {
              console.error('Error actualizando producto:', error);
              this.showToast('Error actualizando producto', 'danger');
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async removeItem(itemId: string) {
    const item = this.currentTicket.items.find(i => i.id === itemId);
    if (!item) return;

    const alert = await this.alertController.create({
      header: 'Eliminar Producto',
      message: `¿Eliminar "${item.name}" del ticket?`,
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Eliminar',
          handler: () => {
            this.ticketService.removeItem(itemId);
            this.showToast('Producto eliminado', 'success');
          }
        }
      ]
    });

    await alert.present();
  }

  async clearTicket() {
    if (this.currentTicket.items.length === 0) return;

    const alert = await this.alertController.create({
      header: 'Limpiar Ticket',
      message: '¿Estás seguro de que quieres limpiar el ticket actual?',
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Limpiar',
          handler: () => {
            this.ticketService.clearTicket();
            this.showToast('Ticket limpiado', 'success');
          }
        }
      ]
    });

    await alert.present();
  }

  async previewTicket() {
    if (this.currentTicket.items.length === 0) {
      this.showToast('El ticket está vacío', 'warning');
      return;
    }

    // Aquí podrías implementar un modal de vista previa
    // Por ahora mostraremos un alert con el resumen
    const itemsList = this.currentTicket.items
      .map(item => `${item.name} - ${item.quantity} x ${item.price}€ = ${item.total}€`)
      .join('\n');

    const alert = await this.alertController.create({
      header: 'Vista Previa del Ticket',
      message: `
Cliente: ${this.currentTicket.customer || 'Sin especificar'}
Pago: ${this.getPaymentMethodText(this.currentTicket.paymentMethod)}

Productos:
${itemsList}

Subtotal: ${this.currentTicket.subtotal}€
IVA: ${this.currentTicket.tax}€
TOTAL: ${this.currentTicket.total}€
      `,
      buttons: ['Cerrar']
    });

    await alert.present();
  }

  async printTicket() {
    if (this.currentTicket.items.length === 0) {
      this.showToast('El ticket está vacío', 'warning');
      return;
    }

    // Verificar si hay impresora disponible
    if (!this.defaultPrinter) {
      await this.showAlert(
        'Sin Impresora Configurada',
        'No hay ninguna impresora conectada. Ve a la pestaña "Impresoras Bluetooth" para conectar una impresora.'
      );
      return;
    }

    try {
      // Actualizar la información del ticket actual antes de imprimir
      this.ticketService.updateTicketInfo({
        customer: this.currentTicket.customer,
        paymentMethod: this.currentTicket.paymentMethod
      });

      // Imprimir el ticket
      await this.ticketService.printTicket(this.currentTicket);

      this.showToast(`Ticket enviado a ${this.defaultPrinter.name}`, 'success');
    } catch (error) {
      console.error('Error imprimiendo ticket:', error);
      await this.showAlert(
        'Error de Impresión',
        error instanceof Error ? error.message : 'No se pudo imprimir el ticket'
      );
    }
  }

  async finalizeTicket() {
    if (this.currentTicket.items.length === 0) {
      this.showToast('El ticket está vacío', 'warning');
      return;
    }

    const alert = await this.alertController.create({
      header: 'Finalizar Ticket',
      message: `Total: ${this.currentTicket.total}€\n¿Finalizar y guardar el ticket?`,
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel'
        },
        {
          text: 'Finalizar',
          handler: async () => {
            try {
              const finalizedTicket = await this.ticketService.finalizeTicket();
              this.showToast(`Ticket ${finalizedTicket.id} finalizado`, 'success');
              this.loadTodayStats(); // Actualizar estadísticas
            } catch (error) {
              console.error('Error finalizando ticket:', error);
              this.showToast('Error finalizando ticket', 'danger');
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async showTicketHistory() {
    // Aquí podrías implementar un modal con el historial
    // Por ahora mostrar un simple alert
    const todayTickets = this.ticketService.getTodayTickets();

    if (todayTickets.length === 0) {
      this.showToast('No hay tickets del día de hoy', 'warning');
      return;
    }

    const ticketsList = todayTickets
      .map(ticket => `${ticket.id} - ${ticket.total}€ (${ticket.items.length} productos)`)
      .join('\n');

    const alert = await this.alertController.create({
      header: 'Tickets de Hoy',
      message: ticketsList,
      buttons: ['Cerrar']
    });

    await alert.present();
  }

  trackByItemId(index: number, item: TicketItem): string {
    return item.id;
  }

  private createEmptyTicket(): Ticket {
    return {
      id: '',
      date: new Date(),
      items: [],
      subtotal: 0,
      tax: 0,
      total: 0,
      paymentMethod: 'cash'
    };
  }

  private getPaymentMethodText(method: string): string {
    switch (method) {
      case 'cash': return 'Efectivo';
      case 'card': return 'Tarjeta';
      case 'transfer': return 'Transferencia';
      default: return 'Otro';
    }
  }

  private loadTodayStats() {
    const todayTickets = this.ticketService.getTodayTickets();
    this.todayStats = {
      ticketCount: todayTickets.length,
      totalAmount: this.ticketService.getTodayTotal()
    };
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
