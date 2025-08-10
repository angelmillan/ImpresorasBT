import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { BehaviorSubject, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class StorageService {
  private isReady = new BehaviorSubject<boolean>(false);

  constructor() {
    this.init();
  }

  private async init(): Promise<void> {
    try {
      // Configurar Storage
      this.isReady.next(true);
    } catch (error) {
      console.error('Error inicializando storage:', error);
    }
  }

  ready(): Observable<boolean> {
    return this.isReady.asObservable();
  }

  async set(key: string, value: any): Promise<void> {
    try {
      await Preferences.set({
        key,
        value: JSON.stringify(value)
      });
    } catch (error) {
      console.error('Error guardando en storage:', error);
      throw error;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const result = await Preferences.get({ key });
      return result.value ? JSON.parse(result.value) : null;
    } catch (error) {
      console.error('Error obteniendo de storage:', error);
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await Preferences.remove({ key });
    } catch (error) {
      console.error('Error eliminando de storage:', error);
      throw error;
    }
  }

  async clear(): Promise<void> {
    try {
      await Preferences.clear();
    } catch (error) {
      console.error('Error limpiando storage:', error);
      throw error;
    }
  }

  async keys(): Promise<string[]> {
    try {
      const result = await Preferences.keys();
      return result.keys;
    } catch (error) {
      console.error('Error obteniendo claves de storage:', error);
      return [];
    }
  }
}
