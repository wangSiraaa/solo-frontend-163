#!/usr/bin/env bash
# 免 root 准备 Chromium 运行所需共享库，并安装 Playwright 浏览器（走 npmmirror 镜像）。
set -euo pipefail
APT=/tmp/apt-local
DEBS=/tmp/debs
LIBS="$HOME/.local/chromelibs"
PKGS="libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libxkbcommon0
libatspi2.0-0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libasound2 libgbm1
libxi6 libdrm2 libwayland-server0"

mkdir -p "$APT/lists/partial" "$APT/archives/partial" "$APT/cache" "$DEBS" "$LIBS"
apt-get -o Dir::State::Lists="$APT/lists" -o Dir::Cache="$APT/cache" \
        -o Dir::State::status=/var/lib/dpkg/status update
cd "$DEBS"
apt-get -o Dir::State::Lists="$APT/lists" -o Dir::Cache="$APT/cache" download $PKGS
for f in "$DEBS"/*.deb; do dpkg-deb -x "$f" "$LIBS"; done

PLAYWRIGHT_DOWNLOAD_HOST=https://registry.npmmirror.com/-/binary/playwright \
  npx playwright install chromium

cat <<EOF
完成。运行测试前请导出：
  export LD_LIBRARY_PATH="$LIBS/usr/lib/aarch64-linux-gnu:$LIBS/lib/aarch64-linux-gnu"
EOF
