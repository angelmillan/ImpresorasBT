#!/bin/bash

# Script para servir la PWA con headers correctos
echo "🚀 Sirviendo Impresoras Bluetooth PWA..."
echo "📱 La aplicación estará disponible en: http://localhost:8080"
echo "💡 Asegúrate de que tu navegador soporte Web Bluetooth API"
echo ""

# Cambiar al directorio de build
cd www

# Usar Python para servir con headers correctos
python3 -m http.server 8080 --bind 127.0.0.1

echo "🛑 Servidor detenido"
