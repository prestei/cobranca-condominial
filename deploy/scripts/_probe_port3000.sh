#!/usr/bin/env bash
set -euo pipefail
ss -ltnp | grep ':3000' || true
pm2 list
tail -30 /root/.pm2/logs/prestei-error-0.log 2>/dev/null || true