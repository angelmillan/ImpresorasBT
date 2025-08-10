# Copilot Instructions

<!-- Use this file to provide workspace-specific custom instructions to Copilot. For more details, visit https://code.visualstudio.com/docs/copilot/copilot-customization#_use-a-githubcopilotinstructionsmd-file -->

## Proyecto: Aplicación PWA de Impresoras Bluetooth

Este proyecto es una aplicación PWA (Progressive Web App) desarrollada con Ionic 8 y Angular 18 para la gestión de impresoras Bluetooth ZEBRA y ESCPOS.

### Arquitectura del Proyecto

- **Framework**: Ionic 8 con Angular 18 (Standalone Components)
- **Tipo**: Progressive Web App (PWA)
- **Lenguaje**: TypeScript
- **Estructura**: Aplicación con tabs

### Funcionalidades Principales

#### Tab 1: Conexión de Impresoras
- Búsqueda y conexión de impresoras Bluetooth y Bluetooth LE
- Soporte para impresoras ZEBRA y ESCPOS
- Persistencia de configuración de impresoras
- Reconexión automática al iniciar la aplicación

#### Tab 2: Tickets ESC/POS
- Componente para crear tickets de compra
- Utilización del modo ESC/POS para impresión
- Gestión de datos de productos y totales

#### Tab 3: Etiquetas Zebra
- Componente para imprimir etiquetas con códigos de barra
- Soporte para codificaciones EAN más usuales
- Específico para impresoras Zebra

#### Tab 4: Configuración
- Datos de la tienda (persistentes)
- Configuración de impresión (persistente)
- Configuración de la aplicación (persistente)
- Información del sistema (navegador, plataforma, soporte Bluetooth, versión)

### Consideraciones de Desarrollo

- Usar Capacitor para funcionalidades nativas
- Implementar persistencia de datos con Storage de Ionic
- Gestión de estado con servicios Angular
- Interfaces TypeScript para tipado fuerte
- Componentes standalone de Angular
- Uso de Web Bluetooth API cuando esté disponible
- Manejo de errores y estados de carga
- Responsive design para diferentes dispositivos

### Patrones de Código

- Servicios singleton para gestión de estado
- Interfaces para todas las estructuras de datos
- Observables para comunicación asíncrona
- Componentes reutilizables
- Separación clara de responsabilidades

### Librerías y Plugins Importantes

- @capacitor/core - Core de Capacitor
- @capacitor/app - Gestión de aplicación
- @capacitor/storage - Persistencia de datos
- @ionic/storage-angular - Storage de Ionic
- Web Bluetooth API para conexiones
