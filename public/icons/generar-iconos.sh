#!/bin/bash
# Script para generar iconos placeholder simples con ImageMagick
# Si no tienes ImageMagick, usa cualquier herramienta online:
# https://realfavicongenerator.net/ con el emoji 💕

# Crear un PNG simple de 512x512 con fondo rosa y corazón
if command -v convert &> /dev/null; then
  convert -size 512x512 xc:"#D4537E" -pointsize 280 -fill white -gravity center -annotate 0 "💕" icon-512.png
  convert icon-512.png -resize 192x192 icon-192.png
  echo "✅ Iconos generados"
else
  echo "⚠️  ImageMagick no está instalado. Descarga iconos manualmente y colócalos aquí:"
  echo "   - icon-192.png (192x192)"
  echo "   - icon-512.png (512x512)"
fi
