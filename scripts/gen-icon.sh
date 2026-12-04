#!/usr/bin/env bash
# 生成应用图标（纯 ImageMagick 绘制，仓库里不存二进制图标）
# 依赖：imagemagick
set -e
cd "$(dirname "$0")/.."
mkdir -p build
convert -size 512x512 xc:none \
  -fill "#070b14" -draw "roundrectangle 8,8 504,504 96,96" \
  -fill none -stroke "#5cc8ff" -strokewidth 14 -draw "circle 256,256 256,96" \
  -fill "#5cc8ff" -stroke none -draw "circle 256,96 256,74" \
  -fill "#ff6b6b" -draw "circle 388,352 388,336" \
  -fill none -stroke "#5cc8ff" -strokewidth 10 -draw "line 256,256 388,352" \
  build/icon.png
cp build/icon.png src/icon.png
echo "icon -> build/icon.png, src/icon.png"
