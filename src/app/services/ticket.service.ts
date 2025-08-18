import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { StorageService } from './storage.service';
import { BluetoothService } from './bluetooth.service';
import { ConfigService } from './config.service';
import { Ticket, TicketItem, TicketConfiguration } from '../interfaces/ticket.interface';

@Injectable({
  providedIn: 'root'
})
export class TicketService {
  private currentTicket = new BehaviorSubject<Ticket>(this.createNewTicket());
  private ticketHistory = new BehaviorSubject<Ticket[]>([]);
  private ticketConfig = new BehaviorSubject<TicketConfiguration>(this.getDefaultConfig());

  private readonly STORAGE_KEYS = {
    HISTORY: 'ticket_history',
    CONFIG: 'ticket_config'
  };

  constructor(
    private storage: StorageService,
    private bluetooth: BluetoothService,
    private config: ConfigService
  ) {
    this.loadTicketHistory();
    this.loadTicketConfiguration();
  }

  // Observables
  getCurrentTicket(): Observable<Ticket> {
    return this.currentTicket.asObservable();
  }

  getTicketHistory(): Observable<Ticket[]> {
    return this.ticketHistory.asObservable();
  }

  getTicketConfiguration(): Observable<TicketConfiguration> {
    return this.ticketConfig.asObservable();
  }

  // Gestión de ticket actual
  addItem(item: Omit<TicketItem, 'id' | 'total'>): void {
    const newItem: TicketItem = {
      ...item,
      id: this.generateId(),
      total: item.quantity * item.price
    };

    const ticket = this.currentTicket.value;
    ticket.items.push(newItem);
    this.updateTicketTotals(ticket);
    this.currentTicket.next(ticket);
  }

  updateItem(itemId: string, updates: Partial<TicketItem>): void {
    const ticket = this.currentTicket.value;
    const itemIndex = ticket.items.findIndex(item => item.id === itemId);

    if (itemIndex >= 0) {
      const updatedItem = { ...ticket.items[itemIndex], ...updates };
      updatedItem.total = updatedItem.quantity * updatedItem.price;
      ticket.items[itemIndex] = updatedItem;

      this.updateTicketTotals(ticket);
      this.currentTicket.next(ticket);
    }
  }

  removeItem(itemId: string): void {
    const ticket = this.currentTicket.value;
    ticket.items = ticket.items.filter(item => item.id !== itemId);
    this.updateTicketTotals(ticket);
    this.currentTicket.next(ticket);
  }

  updateTicketInfo(updates: Partial<Ticket>): void {
    const ticket = { ...this.currentTicket.value, ...updates };
    this.currentTicket.next(ticket);
  }

  clearTicket(): void {
    this.currentTicket.next(this.createNewTicket());
  }

  // Finalización y guardado
  async finalizeTicket(): Promise<Ticket> {
    const ticket = this.currentTicket.value;

    if (ticket.items.length === 0) {
      throw new Error('No se puede finalizar un ticket vacío');
    }

    // Guardar en historial
    const history = this.ticketHistory.value;
    history.unshift(ticket);

    // Mantener solo los últimos 100 tickets
    if (history.length > 100) {
      history.splice(100);
    }

    this.ticketHistory.next(history);
    await this.saveTicketHistory();

    // Crear nuevo ticket
    this.clearTicket();

    return ticket;
  }

  // Impresión
  async printTicket(ticket?: Ticket, printerId?: string): Promise<void> {
    const ticketToPrint = ticket || this.currentTicket.value;

    if (ticketToPrint.items.length === 0) {
      throw new Error('No se puede imprimir un ticket vacío');
    }

    try {
      const escposCommand = await this.generateESCPOSCommand(ticketToPrint);

      if (printerId) {
        await this.bluetooth.sendCommand(printerId, escposCommand, 'ticket');
      } else {
        // Usar impresora por defecto
        const defaultPrinter = this.bluetooth.getDefaultPrinter();

        if (defaultPrinter) {
          console.log('Enviando ticket a impresora por defecto:', defaultPrinter.name);
          await this.bluetooth.sendCommand(defaultPrinter.id, escposCommand, 'ticket');
        } else {
          throw new Error('No hay impresoras conectadas. Por favor, conecta una impresora desde la pestaña "Impresoras Bluetooth"');
        }
      }
    } catch (error) {
      console.error('Error imprimiendo ticket:', error);
      throw error;
    }
  }

  // Configuración
  async updateConfiguration(config: TicketConfiguration): Promise<void> {
    try {
      this.ticketConfig.next(config);
      await this.storage.set(this.STORAGE_KEYS.CONFIG, config);
    } catch (error) {
      console.error('Error actualizando configuración de tickets:', error);
      throw error;
    }
  }

  // Métodos privados
  private createNewTicket(): Ticket {
    return {
      id: this.generateId(),
      date: new Date(),
      items: [],
      subtotal: 0,
      tax: 0,
      total: 0,
      paymentMethod: 'cash'
    };
  }

  private updateTicketTotals(ticket: Ticket): void {
    ticket.subtotal = ticket.items.reduce((sum, item) => sum + item.total, 0);
    ticket.tax = ticket.subtotal * 0.21; // IVA 21%
    ticket.total = ticket.subtotal + ticket.tax;
  }

  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  private getDefaultConfig(): TicketConfiguration {
    return {
      showLogo: true,
      showDate: true,
      showTime: true,
      showTax: true,
      logoPath: '',
      footerMessage: 'Gracias por su compra',
      paperWidth: 48, // 48mm
      fontSize: 12
    };
  }

  private async loadTicketHistory(): Promise<void> {
    try {
      const history = await this.storage.get<Ticket[]>(this.STORAGE_KEYS.HISTORY);
      if (history) {
        // Convertir fechas de string a Date
        const processedHistory = history.map(ticket => ({
          ...ticket,
          date: new Date(ticket.date)
        }));
        this.ticketHistory.next(processedHistory);
      }
    } catch (error) {
      console.error('Error cargando historial de tickets:', error);
    }
  }

  private async saveTicketHistory(): Promise<void> {
    try {
      await this.storage.set(this.STORAGE_KEYS.HISTORY, this.ticketHistory.value);
    } catch (error) {
      console.error('Error guardando historial de tickets:', error);
    }
  }

  private async loadTicketConfiguration(): Promise<void> {
    try {
      const config = await this.storage.get<TicketConfiguration>(this.STORAGE_KEYS.CONFIG);
      if (config) {
        this.ticketConfig.next(config);
      }
    } catch (error) {
      console.error('Error cargando configuración de tickets:', error);
    }
  }

  private async generateESCPOSCommand(ticket: Ticket): Promise<string> {
    const config = this.ticketConfig.value;

    // Obtener datos del store de manera segura
    let storeData: any = null;
    try {
      storeData = await new Promise((resolve, reject) => {
        this.config.getStoreData().subscribe({
          next: (data) => resolve(data),
          error: (error) => reject(error)
        });
      });
    } catch (error) {
      console.warn('No se pudieron obtener los datos de la tienda:', error);
    }

    let command = '';

    // Inicializar impresora
    command += '\x1B\x40'; // ESC @

    // Configurar papel
    command += '\x1B\x61\x01'; // ESC a 1 (centrado)

    // Logo y cabecera
    if (config.showLogo && storeData) {
      command += `\x1B\x21\x10${storeData.name || 'Mi Tienda'}\n`; // ESC ! 16 (doble altura)
      command += '\x1B\x21\x00'; // ESC ! 0 (normal)
      if (storeData.address) command += `${storeData.address}\n`;
      if (storeData.phone) command += `${storeData.phone}\n`;
      if (storeData.email) command += `${storeData.email}\n`;
      command += '--------------------------------\n';
    } else {
      // Cabecera simple si no hay datos de la tienda
      command += '\x1B\x21\x10TICKET DE COMPRA\n';
      command += '\x1B\x21\x00';
      command += '--------------------------------\n';
    }

    // Fecha y hora
    if (config.showDate) {
      const date = ticket.date.toLocaleDateString('es-ES');
      const time = ticket.date.toLocaleTimeString('es-ES');
      command += `Fecha: ${date}`;
      if (config.showTime) {
        command += ` ${time}`;
      }
      command += '\n';
    }

    command += `Ticket: ${ticket.id}\n`;
    if (ticket.customer) {
      command += `Cliente: ${ticket.customer}\n`;
    }
    command += '--------------------------------\n';

    // Productos
    command += '\x1B\x61\x00'; // ESC a 0 (izquierda)
    for (const item of ticket.items) {
      const name = item.name.padEnd(20).substring(0, 20);
      const qty = item.quantity.toString().padStart(3);
      const price = item.price.toFixed(2).padStart(8);
      const total = item.total.toFixed(2).padStart(8);

      command += `${name}\n`;
      command += `${qty} x ${price} = ${total}\n`;
      if (item.category) {
        command += `    (${item.category})\n`;
      }
    }

    command += '--------------------------------\n';

    // Totales
    command += '\x1B\x61\x02'; // ESC a 2 (derecha)
    command += `Subtotal: ${ticket.subtotal.toFixed(2)}€\n`;

    if (config.showTax) {
      command += `IVA (21%): ${ticket.tax.toFixed(2)}€\n`;
    }

    command += '\x1B\x21\x10'; // ESC ! 16 (doble altura)
    command += `TOTAL: ${ticket.total.toFixed(2)}€\n`;
    command += '\x1B\x21\x00'; // ESC ! 0 (normal)

    // Método de pago
    command += '\x1B\x61\x01'; // ESC a 1 (centrado)
    command += '--------------------------------\n';
    command += `Pago: ${this.getPaymentMethodText(ticket.paymentMethod)}\n`;

    // Mensaje final
    if (config.footerMessage) {
      command += '--------------------------------\n';
      command += `${config.footerMessage}\n`;
    } else {
      command += '--------------------------------\n';
      command += 'Gracias por su compra\n';
    }

    // Cortar papel
    command += '\n\n\n';
    command += '\x1D\x56\x42\x00'; // GS V B 0 (corte completo)

    return command;
  }

  private getPaymentMethodText(method: string): string {
    switch (method) {
      case 'cash': return 'Efectivo';
      case 'card': return 'Tarjeta';
      case 'transfer': return 'Transferencia';
      default: return 'Otro';
    }
  }

  // Métodos de utilidad
  getTicketById(id: string): Ticket | undefined {
    return this.ticketHistory.value.find(ticket => ticket.id === id);
  }

  async searchTickets(query: string): Promise<Ticket[]> {
    const history = this.ticketHistory.value;
    const lowerQuery = query.toLowerCase();

    return history.filter(ticket =>
      ticket.id.toLowerCase().includes(lowerQuery) ||
      ticket.customer?.toLowerCase().includes(lowerQuery) ||
      ticket.items.some(item => item.name.toLowerCase().includes(lowerQuery))
    );
  }

  getTodayTickets(): Ticket[] {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return this.ticketHistory.value.filter(ticket => {
      const ticketDate = new Date(ticket.date);
      ticketDate.setHours(0, 0, 0, 0);
      return ticketDate.getTime() === today.getTime();
    });
  }

  getTodayTotal(): number {
    return this.getTodayTickets().reduce((sum, ticket) => sum + ticket.total, 0);
  }
}
