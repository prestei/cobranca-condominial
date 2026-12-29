#!/usr/bin/env bash
# Lógica na VPS — invocado só via: python3 deploy/vps.py remote <comando>
set -euo pipefail
usage() {
  echo "Uso: python3 deploy/vps.py remote {bootstrap|deploy|git-sync|sync-env|auto-pull|reset|zerar-banco|install-timer|disk-guard}"
}

git_sync_backup_dir() {
  local app_dir="${1:-${APP_DIR:-/opt/cobranca-condominial}}"
  echo "${app_dir}/deploy/runtime/.git-sync-backup"
}

prune_deploy_disk() {
  local app_dir="${APP_DIR:-/opt/cobranca-condominial}"
  local backup_dir="${app_dir}/deploy/runtime/backups"
  local keep_dumps="${DEPLOY_KEEP_DB_DUMPS:-5}"

  rm -rf \
    "${app_dir}/.next-candidate" \
    "${app_dir}/.next-deploy-backup" \
    "${app_dir}/.deploy-modules-staging" \
    "${app_dir}/node_modules.previous" \
    "${app_dir}/node_modules.runtime" \
    "$(git_sync_backup_dir "$app_dir")" \
    2>/dev/null || true

  find /tmp -maxdepth 1 \( -type f -o -type d \) -name 'tmp.*' -mmin +30 -exec rm -rf {} + 2>/dev/null || true

  if [[ -d "$backup_dir" ]]; then
    # shellcheck disable=SC2012
    mapfile -t old_dumps < <(ls -1t "$backup_dir"/*.sql.gz 2>/dev/null | tail -n +"$((keep_dumps + 1))" || true)
    if ((${#old_dumps[@]} > 0)); then
      rm -f "${old_dumps[@]}"
      echo "==> Removidos ${#old_dumps[@]} dump(s) antigo(s)"
    fi
  fi

  npm cache clean --force >/dev/null 2>&1 || true
  journalctl --vacuum-size=200M >/dev/null 2>&1 || true
  command -v apt-get >/dev/null 2>&1 && apt-get clean >/dev/null 2>&1 || true
}

cmd_disk_guard() {
  APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
  echo "==> Limpeza de artefatos (${APP_DIR})"
  prune_deploy_disk
  df -h
}

acquire_deploy_lock() {
  local wait_s="${1:-300}"
  exec 9>/var/lock/cobranca-deploy.lock
  if ! flock -w "$wait_s" 9; then
    echo "ERROR: outro deploy/git-sync em andamento (lock /var/lock/cobranca-deploy.lock)" >&2
    exit 1
  fi
}

write_systemd_units() {
  local app_dir="${APP_DIR:-/opt/cobranca-condominial}"
  tee /etc/systemd/system/cobranca-app.service > /dev/null <<UNIT
[Unit]
Description=Cobrança condominial (Next.js)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=cobranca
Group=cobranca
WorkingDirectory=${app_dir}
EnvironmentFile=${app_dir}/.env
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm run start -- --hostname 127.0.0.1 --port 3000
Restart=on-failure
RestartSec=5
TimeoutStopSec=30
KillSignal=SIGTERM
Nice=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT

  tee /etc/systemd/system/cobranca-auto-deploy.service > /dev/null <<UNIT
[Unit]
Description=Cobrança condominial — auto deploy (git pull + build)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=root
Environment=HOME=/root
Environment=APP_DIR=${app_dir}
Environment=DEPLOY_BRANCH=main
Environment=DEPLOY_REMOTE=origin
ExecStart=/usr/bin/python3 ${app_dir}/deploy/vps.py remote auto-pull
Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=7
UNIT

  tee /etc/systemd/system/cobranca-auto-deploy.timer > /dev/null <<UNIT
[Unit]
Description=Cobrança condominial — verificar GitHub a cada 2 minutos

[Timer]
OnBootSec=2min
OnUnitActiveSec=2min
AccuracySec=30s
Persistent=true
Unit=cobranca-auto-deploy.service

[Install]
WantedBy=timers.target
UNIT
  tee /etc/systemd/system/cobranca-backup-banco.service > /dev/null <<UNIT
[Unit]
Description=Cobrança condominial — backup diário PostgreSQL (e-mail + Drive)
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=oneshot
User=cobranca
Group=cobranca
WorkingDirectory=${app_dir}
EnvironmentFile=${app_dir}/.env
Environment=TZ=America/Bahia
ExecStart=${app_dir}/deploy/backup-banco.sh
Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=7

[Install]
WantedBy=multi-user.target
UNIT

  tee /etc/systemd/system/cobranca-backup-banco.timer > /dev/null <<UNIT
[Unit]
Description=Cobrança condominial — backup PostgreSQL todo dia às 19h (America/Bahia)

[Timer]
OnCalendar=*-*-* 19:00:00
Timezone=America/Bahia
Persistent=true
AccuracySec=1min
Unit=cobranca-backup-banco.service

[Install]
WantedBy=timers.target
UNIT

  chmod 644 /etc/systemd/system/cobranca-app.service \
    /etc/systemd/system/cobranca-auto-deploy.service \
    /etc/systemd/system/cobranca-auto-deploy.timer \
    /etc/systemd/system/cobranca-backup-banco.service \
    /etc/systemd/system/cobranca-backup-banco.timer
  chmod +x "${app_dir}/deploy/backup-banco.sh" 2>/dev/null || true
}

# --- bootstrap ---
cmd_bootstrap() {
set -euo pipefail
# Bootstrap na VPS limpa: Node, Caddy, PostgreSQL, firewall, systemd — sem Docker.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
DOMAIN="${DOMAIN:-danieljorgeadv.com}"
INSTALL_LOCAL_POSTGRES="${INSTALL_LOCAL_POSTGRES:-1}"
ENV_FILE="${APP_DIR}/.env"

log() { echo "==> $*"; }

die() { echo "ERROR: $*" >&2; exit 1; }

# Evita falha quando unattended-upgrades / needrestart ainda seguram o dpkg.
wait_for_apt() {
  local timeout="${APT_LOCK_WAIT_SEC:-600}"
  local interval=5
  local elapsed=0
  local locked=0
  while (( elapsed < timeout )); do
    locked=0
    for lock in /var/lib/dpkg/lock-frontend /var/lib/dpkg/lock /var/cache/apt/archives/lock; do
      if fuser "$lock" >/dev/null 2>&1; then
        locked=1
        break
      fi
    done
    if (( locked == 0 )); then
      return 0
    fi
    if (( elapsed == 0 )); then
      log "Aguardando outro apt/dpkg liberar o lock..."
    fi
    sleep "$interval"
    elapsed=$((elapsed + interval))
  done
  die "Timeout (${timeout}s) aguardando lock do apt/dpkg"
}

apt_get() {
  wait_for_apt
  apt-get -o DPkg::Lock::Timeout="${APT_LOCK_WAIT_SEC:-600}" "$@"
}

pause_conflicting_apt_services() {
  systemctl stop unattended-upgrades.service 2>/dev/null || true
  systemctl stop apt-daily.service apt-daily-upgrade.service 2>/dev/null || true
  wait_for_apt
}

load_env() {
  if [[ -f "$ENV_FILE" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "$ENV_FILE"
    set +a
  fi
}

install_base() {
  export DEBIAN_FRONTEND=noninteractive
  apt_get update -y
  # Sem build-essential: dependências npm são pré-compiladas (bcryptjs etc.).
  apt_get install -y curl git ufw openssl ca-certificates gnupg rsync
  wait_for_apt
}

install_node() {
  if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    log "Node já instalado: $(node -v) / npm $(npm -v)"
    return
  fi
  # Pacote nodejs do Ubuntu costuma vir sem npm; NodeSource traz os dois.
  log "Instalando Node.js 22 + npm (NodeSource)"
  local attempt ns_ok=0
  for attempt in 1 2 3; do
    wait_for_apt
    if curl -fsSL https://deb.nodesource.com/setup_22.x | bash -; then
      ns_ok=1
      break
    fi
    log "NodeSource setup falhou (tentativa ${attempt}/3) — aguardando lock do apt"
    sleep 10
  done
  [[ "$ns_ok" -eq 1 ]] || die "NodeSource setup falhou após 3 tentativas"
  apt_get install -y nodejs
  if ! command -v npm >/dev/null 2>&1; then
    apt_get install -y npm || true
  fi
  if ! command -v npm >/dev/null 2>&1; then
    die "npm indisponível após instalação do Node"
  fi
  node -v
  npm -v
}

install_caddy() {
  if command -v caddy >/dev/null 2>&1; then
    log "Caddy já instalado"
    return
  fi
  log "Instalando Caddy"
  apt_get install -y debian-keyring debian-archive-keyring apt-transport-https
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt_get update -y
  apt_get install -y caddy
}

install_postgres() {
  if [[ "$INSTALL_LOCAL_POSTGRES" != "1" ]]; then
    log "PostgreSQL local desligado (INSTALL_LOCAL_POSTGRES=0)"
    return
  fi

  if ! command -v psql >/dev/null 2>&1; then
    log "Instalando PostgreSQL"
    apt_get install -y postgresql postgresql-contrib
  else
    log "PostgreSQL já instalado"
  fi
  systemctl enable --now postgresql

  local db_name="${POSTGRES_DB:-cobranca_condominial}"
  local db_user="${POSTGRES_USER:-cobranca}"
  local db_pass="${POSTGRES_PASSWORD:-}"

  if [[ -z "$db_pass" ]]; then
    die "POSTGRES_PASSWORD ausente em .env"
  fi

  log "Garantindo role/banco ${db_user}/${db_name}"
  sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${db_user}') THEN
    CREATE ROLE ${db_user} LOGIN PASSWORD '${db_pass}';
  ELSE
    ALTER ROLE ${db_user} WITH LOGIN PASSWORD '${db_pass}';
  END IF;
END
\$\$;
SQL

  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${db_name}'" | grep -q 1; then
    sudo -u postgres createdb -O "${db_user}" "${db_name}"
  fi

  # Acesso local via senha (app em 127.0.0.1)
  local pg_hba
  pg_hba="$(sudo -u postgres psql -tAc 'SHOW hba_file')"
  if [[ -n "$pg_hba" && -f "$pg_hba" ]]; then
    if ! grep -q "cobranca-app-local" "$pg_hba"; then
      echo "# cobranca-app-local" >>"$pg_hba"
      echo "host    ${db_name}    ${db_user}    127.0.0.1/32    scram-sha-256" >>"$pg_hba"
      echo "host    ${db_name}    ${db_user}    ::1/128         scram-sha-256" >>"$pg_hba"
      systemctl reload postgresql || systemctl restart postgresql
    fi
  fi
}

configure_swap() {
  local swapfile="/swapfile"
  local size_mb="${SWAP_MB:-2048}"
  if swapon --show 2>/dev/null | grep -q "$swapfile"; then
    log "Swap ${swapfile} já ativo"
    return
  fi
  if [[ -f "$swapfile" ]]; then
    swapon "$swapfile" 2>/dev/null && return
  fi
  log "Swap ${size_mb}MB (${swapfile}) para npm ci / next build"
  fallocate -l "${size_mb}M" "$swapfile" 2>/dev/null || dd if=/dev/zero of="$swapfile" bs=1M count="$size_mb" status=none
  chmod 600 "$swapfile"
  mkswap "$swapfile" >/dev/null
  swapon "$swapfile"
  if ! grep -q "$swapfile" /etc/fstab 2>/dev/null; then
    echo "$swapfile none swap sw 0 0" >>/etc/fstab
  fi
}

configure_firewall() {
  log "Firewall UFW (22/80/443)"
  ufw allow OpenSSH >/dev/null 2>&1 || ufw allow 22/tcp >/dev/null 2>&1 || true
  ufw allow 80/tcp >/dev/null 2>&1 || true
  ufw allow 443/tcp >/dev/null 2>&1 || true
  ufw --force enable >/dev/null 2>&1 || true
}

configure_caddy() {
  local email="${ACME_EMAIL:-admin@${DOMAIN}}"
  log "Configurando Caddy para ${DOMAIN}"
  mkdir -p /etc/caddy
  cat > /etc/caddy/Caddyfile <<EOF
{
  email ${email}
}

${DOMAIN}, www.${DOMAIN} {
  encode gzip zstd
  reverse_proxy 127.0.0.1:3000

  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"
    X-Content-Type-Options nosniff
    X-Frame-Options DENY
    Referrer-Policy strict-origin-when-cross-origin
    -Server
  }
}

# Acesso direto pelo IP enquanto o DNS não propaga (HTTP)
:80 {
  reverse_proxy 127.0.0.1:3000
}
EOF
  systemctl enable --now caddy
  systemctl reload caddy || systemctl restart caddy
}



install_app_unit() {
  log "Instalando unit systemd cobranca-app"
  id -u cobranca >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin cobranca
  mkdir -p "$APP_DIR"
  chown -R cobranca:cobranca "$APP_DIR" || true

  write_systemd_units
  systemctl daemon-reload
  systemctl enable cobranca-app.service >/dev/null 2>&1 || true
}

  pause_conflicting_apt_services
  load_env
  install_base
  install_node
  install_caddy
  install_postgres
  configure_swap
  configure_firewall
  configure_caddy
  install_app_unit
  log "Bootstrap concluído"
}

# --- deploy ---
cmd_deploy() {
set -euo pipefail
# Deploy sem derrubar produção durante build: artefato em .next-candidate; cutover só se build/health ok.
set -euo pipefail

exec 9>/var/lock/cobranca-deploy.lock
if ! flock -w 900 9; then
  echo "ERROR: outro deploy ainda em andamento (lock /var/lock/cobranca-deploy.lock)" >&2
  exit 1
fi

APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
cd "$APP_DIR"

DEPLOY_START_TS="$(date +%s)"
DEPLOY_CACHE_DIR=".deploy-cache"
NEXT_LIVE=".next"
NEXT_CANDIDATE=".next-candidate"
NEXT_BACKUP_DIR=".next-deploy-backup"
MODULES_STAGING=".deploy-modules-staging"
BUILT_COMMIT_FILE="${DEPLOY_CACHE_DIR}/built-commit"
DID_NPM_CI=0
DID_BUILD=0
DID_CUTOVER=0
MODULES_RENAMED=0

log_step() { echo "==> [$(date +%H:%M:%S)] $*"; }

next_runnable_dir() {
  local dir="$1"
  [[ -d "$dir" ]] && [[ -f "$dir/BUILD_ID" ]] && [[ -f "$dir/prerender-manifest.json" ]]
}

node_modules_ready() {
  [[ -f node_modules/next/package.json ]] \
    && [[ -d node_modules/tailwindcss ]] \
    && [[ -d node_modules/.prisma/client || -d node_modules/@prisma/client ]]
}

lockfile_hash() {
  sha256sum package-lock.json | awk '{print $1}'
}

app_paths_for_build=(
  src
  prisma
  public
  package.json
  package-lock.json
  next.config.ts
  next.config.js
  next.config.mjs
  tsconfig.json
  postcss.config.mjs
  postcss.config.js
)

app_sources_changed() {
  local last="${1:-}"
  local current
  current="$(git rev-parse HEAD 2>/dev/null || true)"
  if [[ -z "$last" || -z "$current" ]]; then
    return 0
  fi
  if ! git cat-file -e "${last}^{commit}" 2>/dev/null; then
    return 0
  fi
  if git diff-tree --quiet "$last" "$current" -- "${app_paths_for_build[@]}"; then
    return 1
  fi
  return 0
}

cleanup_candidate_artifacts() {
  rm -rf "$NEXT_CANDIDATE" "$MODULES_STAGING" 2>/dev/null || true
}

restore_node_modules_after_failed_build() {
  if [[ -L node_modules ]]; then
    rm -f node_modules
  fi
  if [[ "${MODULES_RENAMED}" -eq 1 && -d node_modules.runtime ]]; then
    mv node_modules.runtime node_modules
    MODULES_RENAMED=0
  fi
}

# Falha antes do cutover: produção (.next + processo) permanece como estava.
abort_before_cutover() {
  local code="${1:-1}"
  cleanup_candidate_artifacts
  restore_node_modules_after_failed_build
  trap - ERR
  echo "ERROR: deploy abortado — aplicação em produção não foi alterada" >&2
  exit "$code"
}

# Falha depois do cutover: restaura .next anterior e reinicia.
rollback_live_after_cutover() {
  local code="${1:-1}"
  echo "==> Rollback pós-cutover: restaurando build anterior" >&2
  if [[ -d "$NEXT_BACKUP_DIR" ]]; then
    rm -rf "$NEXT_LIVE" 2>/dev/null || true
    mv "$NEXT_BACKUP_DIR" "$NEXT_LIVE"
  fi
  if [[ -d node_modules.previous ]]; then
    rm -rf node_modules 2>/dev/null || true
    mv node_modules.previous node_modules
  fi
  systemctl restart cobranca-app.service >/dev/null 2>&1 \
    || systemctl start cobranca-app.service >/dev/null 2>&1 \
    || true
  trap - ERR
  exit "$code"
}

deploy_trap_err() {
  if [[ "$DID_CUTOVER" -eq 1 ]]; then
    rollback_live_after_cutover "$?"
  else
    abort_before_cutover "$?"
  fi
}

trap deploy_trap_err ERR

ENV_FILE=".env"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: falta ${ENV_FILE} na raiz do app (${APP_DIR})" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL obrigatória em ${ENV_FILE}" >&2
  exit 1
fi
if [[ -z "${AUTH_SECRET:-}" || ${#AUTH_SECRET} -lt 32 ]]; then
  echo "ERROR: AUTH_SECRET com pelo menos 32 caracteres" >&2
  exit 1
fi

FORCE="${DEPLOY_FORCE:-0}"
mkdir -p "$DEPLOY_CACHE_DIR"

LOCK_HASH_FILE="${DEPLOY_CACHE_DIR}/package-lock.sha256"
current_lock_hash="$(lockfile_hash)"
saved_lock_hash="$(cat "$LOCK_HASH_FILE" 2>/dev/null || true)"
prev_commit="$(cat "$BUILT_COMMIT_FILE" 2>/dev/null || true)"
if [[ -z "$prev_commit" ]]; then
  prev_commit="$(git rev-parse ORIG_HEAD 2>/dev/null || true)"
fi

need_npm_ci=1
if [[ "$FORCE" == "1" ]]; then
  log_step "DEPLOY_FORCE=1 — npm ci obrigatório"
elif ! node_modules_ready; then
  log_step "node_modules incompleto — npm ci"
elif [[ -n "$saved_lock_hash" && "$saved_lock_hash" == "$current_lock_hash" ]]; then
  need_npm_ci=0
elif [[ -z "$saved_lock_hash" && -n "$prev_commit" ]] \
    && git cat-file -e "${prev_commit}^{commit}" 2>/dev/null \
    && git diff-tree --quiet "$prev_commit" HEAD -- package-lock.json package.json; then
  need_npm_ci=0
fi

install_modules_staging() {
  rm -rf "$MODULES_STAGING"
  mkdir -p "$MODULES_STAGING"
  cp -a package.json package-lock.json "$MODULES_STAGING/"
  # postinstall roda prisma generate; precisa do schema no cwd do npm ci
  if [[ -d prisma ]]; then
    cp -a prisma "$MODULES_STAGING/"
  fi
  if ! (
    cd "$MODULES_STAGING"
    npm ci --include=dev --prefer-offline --no-audit --no-fund
  ); then
    log_step "npm ci (staging) falhou; limpando cache e retentando"
    npm cache clean --force >/dev/null 2>&1 || true
    rm -rf "$MODULES_STAGING/node_modules"
    (
      cd "$MODULES_STAGING"
      npm ci --include=dev --no-audit --no-fund
    )
  fi
  DID_NPM_CI=1
}

use_staging_modules_for_build() {
  if [[ ! -d "$MODULES_STAGING/node_modules" ]]; then
    return
  fi
  if [[ -e node_modules && ! -L node_modules ]]; then
    mv node_modules node_modules.runtime
    MODULES_RENAMED=1
  elif [[ -L node_modules ]]; then
    rm -f node_modules
  fi
  ln -sf "${APP_DIR}/${MODULES_STAGING}/node_modules" node_modules
}

log_step "Dependências"
if [[ "$need_npm_ci" -eq 0 ]]; then
  log_step "package-lock inalterado — reutilizando node_modules (app segue no ar)"
else
  log_step "npm ci em ${MODULES_STAGING} (produção continua no ar)"
  install_modules_staging
  use_staging_modules_for_build
fi
printf '%s\n' "$current_lock_hash" > "$LOCK_HASH_FILE"

prisma_mark_applied() {
  npx prisma migrate resolve --applied "$1" >/dev/null 2>&1 || true
}

db_has_app_schema() {
  local reg
  reg="$(psql "$DATABASE_URL" -tAc "SELECT COALESCE(to_regclass('public.\"user\"')::text, to_regclass('public.usuario')::text, to_regclass('public.condominio')::text)" 2>/dev/null | tr -d '[:space:]')"
  [[ -n "$reg" && "$reg" != "-" ]]
}

prisma_resolve_failed() {
  local names name
  names="$(psql "$DATABASE_URL" -tAc "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL ORDER BY started_at" 2>/dev/null || true)"
  while IFS= read -r name; do
    name="$(printf '%s' "$name" | tr -d '[:space:]')"
    [[ -z "$name" ]] && continue
    log_step "Migration falha pendente: resolve --rolled-back ${name}"
    npx prisma migrate resolve --rolled-back "$name" || true
  done <<< "$names"
}

SCHEMA_HASH_FILE="${DEPLOY_CACHE_DIR}/schema.sha256"
schema_hash=""
if [[ -f prisma/schema.prisma ]]; then
  schema_hash="$(sha256sum prisma/schema.prisma | awk '{print $1}')"
fi
need_prisma_generate=1
if [[ "$DID_NPM_CI" -eq 1 ]]; then
  need_prisma_generate=0
elif [[ "$FORCE" != "1" && -n "$schema_hash" && -f "$SCHEMA_HASH_FILE" \
    && "$(cat "$SCHEMA_HASH_FILE")" == "$schema_hash" \
    && -d node_modules/.prisma/client ]]; then
  need_prisma_generate=0
fi

if [[ "$need_prisma_generate" -eq 1 ]]; then
  log_step "Prisma generate"
  npx prisma generate
else
  log_step "Prisma generate — pulado (schema inalterado)"
fi
if [[ -n "$schema_hash" ]]; then
  printf '%s\n' "$schema_hash" > "$SCHEMA_HASH_FILE"
fi

log_step "Prisma migrate deploy"
if db_has_app_schema; then
  prisma_mark_applied "20260307131500_initial"
  prisma_resolve_failed
  npx prisma migrate deploy
else
  log_step "Banco vazio (VPS nova): migrate deploy"
  prisma_resolve_failed
  npx prisma migrate deploy
fi

if [[ "${DEPLOY_SEED_IF_EMPTY:-}" == "1" ]]; then
  user_count="$(psql "$DATABASE_URL" -tAc 'SELECT COUNT(*)::text FROM usuario' 2>/dev/null | tr -d '[:space:]' || true)"
  if [[ -z "$user_count" || "$user_count" == "0" ]]; then
    log_step "Banco sem usuários — prisma db seed"
    npx prisma db seed
  else
    log_step "Seed omitido (já há ${user_count} usuário(s))"
  fi
fi

ensure_swap_for_build() {
  # Arquivo extra: nunca faz swapoff do /swapfile (produção permanece no ar).
  local extra_file="/swapfile-build"
  local extra_mb="${DEPLOY_SWAP_EXTRA_MB:-2048}"
  local min_total_mb="${DEPLOY_SWAP_MIN_MB:-4096}"
  local current_mb
  current_mb="$(free -m | awk '/^Swap:/ {print $2}')"
  if [[ "${current_mb:-0}" -ge "$min_total_mb" ]]; then
    return
  fi
  if swapon --show 2>/dev/null | grep -q "$extra_file"; then
    return
  fi
  if [[ -f "$extra_file" ]]; then
    swapon "$extra_file" 2>/dev/null && return
  fi
  log_step "Swap extra ${extra_mb}MB em ${extra_file} (app no ar; /swapfile intacto)"
  fallocate -l "${extra_mb}M" "$extra_file" 2>/dev/null || dd if=/dev/zero of="$extra_file" bs=1M count="$extra_mb" status=none
  chmod 600 "$extra_file"
  mkswap "$extra_file" >/dev/null
  swapon "$extra_file"
  if ! grep -q "$extra_file" /etc/fstab 2>/dev/null; then
    echo "$extra_file none swap sw 0 0" >>/etc/fstab
  fi
}

prepare_next_candidate() {
  rm -rf "$NEXT_CANDIDATE"
  mkdir -p "$NEXT_CANDIDATE"
  if [[ -d "${NEXT_LIVE}/cache" ]]; then
    mkdir -p "${NEXT_CANDIDATE}/cache"
    cp -a "${NEXT_LIVE}/cache/." "${NEXT_CANDIDATE}/cache/" 2>/dev/null || true
    log_step "Cache Next copiado de ${NEXT_LIVE} para o build candidato"
  fi
}

LAST_BUILT="$prev_commit"
need_build=1
if [[ "$FORCE" == "1" ]]; then
  log_step "DEPLOY_FORCE=1 — rebuild obrigatório"
elif [[ "$DID_NPM_CI" -eq 1 ]]; then
  log_step "Dependências novas — rebuild necessário"
elif ! next_runnable_dir "$NEXT_LIVE"; then
  log_step "Sem build em produção — rebuild necessário"
elif ! app_sources_changed "$LAST_BUILT"; then
  need_build=0
fi

if [[ "$need_build" -eq 1 ]]; then
  ensure_swap_for_build
  prepare_next_candidate
  log_step "Build Next.js em ${NEXT_CANDIDATE} (produção em ${NEXT_LIVE} — app no ar)"
  BUILD_NODE_OPTIONS="${DEPLOY_BUILD_NODE_OPTIONS:---max-old-space-size=1536}"
  # nice: o cobranca-app continua atendendo; o compile não compete em CPU no mesmo nível.
  if command -v ionice >/dev/null 2>&1; then
    NEXT_DIST_DIR="$NEXT_CANDIDATE" NODE_OPTIONS="$BUILD_NODE_OPTIONS" \
      nice -n 10 ionice -c 2 -n 7 npm run build -- --webpack
  else
    NEXT_DIST_DIR="$NEXT_CANDIDATE" NODE_OPTIONS="$BUILD_NODE_OPTIONS" \
      nice -n 10 npm run build -- --webpack
  fi
  if ! next_runnable_dir "$NEXT_CANDIDATE"; then
    echo "ERROR: build candidato inválido (sintaxe/compilação ou artefato incompleto)" >&2
    abort_before_cutover 1
  fi
  DID_BUILD=1
else
  log_step "Código do app inalterado desde ${LAST_BUILT:0:7} — sem build"
  restore_node_modules_after_failed_build
  cleanup_candidate_artifacts
fi

NEED_RESTART=0
if [[ "$DID_BUILD" -eq 1 ]]; then
  NEED_RESTART=1
  log_step "Cutover: promovendo ${NEXT_CANDIDATE} → ${NEXT_LIVE}"
  rm -rf "$NEXT_BACKUP_DIR"
  if next_runnable_dir "$NEXT_LIVE"; then
    mv "$NEXT_LIVE" "$NEXT_BACKUP_DIR"
  fi
  mv "$NEXT_CANDIDATE" "$NEXT_LIVE"
  DID_CUTOVER=1

  if [[ "$DID_NPM_CI" -eq 1 && -d "${MODULES_STAGING}/node_modules" ]]; then
    if [[ -L node_modules ]]; then
      rm -f node_modules
    fi
    if [[ -d node_modules ]]; then
      mv node_modules node_modules.previous
    elif [[ "${MODULES_RENAMED}" -eq 1 && -d node_modules.runtime ]]; then
      mv node_modules.runtime node_modules.previous
      MODULES_RENAMED=0
    fi
    mv "${MODULES_STAGING}/node_modules" node_modules
    rmdir "$MODULES_STAGING" 2>/dev/null || true
  else
    restore_node_modules_after_failed_build
  fi
fi

log_step "Permissões do usuário do serviço"
id -u cobranca >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin cobranca
chown cobranca:cobranca .env 2>/dev/null || true
if [[ "$DID_BUILD" -eq 1 ]]; then
  chown -R cobranca:cobranca "$NEXT_LIVE"
  if [[ -d node_modules ]]; then
    chown -R cobranca:cobranca node_modules
  fi
fi

if declare -f write_systemd_units >/dev/null 2>&1; then
  log_step "Atualiza unit systemd"
  write_systemd_units
fi

chmod +x "${APP_DIR}/deploy/backup-banco.sh" 2>/dev/null || true
systemctl enable --now cobranca-backup-banco.timer >/dev/null 2>&1 || true

if [[ "$NEED_RESTART" -eq 1 ]]; then
  log_step "Reinicia serviço (única troca de processo)"
  systemctl daemon-reload || true
  systemctl enable cobranca-app.service >/dev/null 2>&1 || true
  systemctl restart cobranca-app.service
else
  log_step "Sem alteração de artefato — serviço não reiniciado"
  if ! systemctl is-active --quiet cobranca-app.service 2>/dev/null; then
    log_step "Serviço parado — subindo"
    systemctl start cobranca-app.service
    NEED_RESTART=1
  fi
fi

if [[ "$NEED_RESTART" -eq 1 ]]; then
  log_step "Healthcheck pós-cutover"
  ok=0
  for i in $(seq 1 40); do
    if curl -fsS "http://127.0.0.1:3000/login" >/dev/null 2>&1; then
      ok=1
      break
    fi
    sleep 1
  done
  if [[ "$ok" -ne 1 ]]; then
    echo "ERROR: nova versão não respondeu em :3000" >&2
    journalctl -u cobranca-app.service -n 80 --no-pager || true
    rollback_live_after_cutover 1
  fi
fi

rm -rf "$NEXT_BACKUP_DIR" node_modules.previous node_modules.runtime "$MODULES_STAGING" 2>/dev/null || true
git rev-parse HEAD > "$BUILT_COMMIT_FILE" 2>/dev/null || true
trap - ERR

elapsed="$(( $(date +%s) - DEPLOY_START_TS ))"
echo "Deploy OK em ${elapsed}s (zero-downtime no build; cutover=${DID_CUTOVER}; npm_ci=${DID_NPM_CI}; build=${DID_BUILD})"
systemctl --no-pager --full status cobranca-app.service | head -n 20 || true
}

# --- git-sync ---
cmd_git_sync() {
set -euo pipefail
# Atualiza o código na VPS via git (clone, fetch + reset). Preserva .env na raiz.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
BRANCH="${DEPLOY_BRANCH:-main}"
REMOTE_NAME="${DEPLOY_REMOTE:-origin}"
REMOTE_URL="${REMOTE_URL:-https://github.com/prestei/cobranca-condominial.git}"

log() { echo "==> $*"; }
die() { echo "ERROR: $*" >&2; exit 1; }

if [[ -z "$REMOTE_URL" ]]; then
  die "REMOTE_URL obrigatório"
fi

# Repo privado: passe GITHUB_DEPLOY_TOKEN (read-only) no ambiente do comando.
if [[ -n "${GITHUB_DEPLOY_TOKEN:-}" ]] && [[ "$REMOTE_URL" == https://github.com/* ]]; then
  REMOTE_URL="https://${GITHUB_DEPLOY_TOKEN}@github.com/${REMOTE_URL#https://github.com/}"
fi

git config --global --add safe.directory "$APP_DIR" 2>/dev/null || true
export HOME="${HOME:-/root}"
GIT=(git -c "safe.directory=${APP_DIR}")

ENV_FILE="${APP_DIR}/.env"
ENV_BACKUP=""
SYNC_BACKUP_DIR="$(git_sync_backup_dir "$APP_DIR")"

backup_local_state() {
  rm -rf "$SYNC_BACKUP_DIR"
  mkdir -p "$SYNC_BACKUP_DIR"
  if [[ -f "$ENV_FILE" ]]; then
    ENV_BACKUP="${SYNC_BACKUP_DIR}/.env"
    cp -a "$ENV_FILE" "$ENV_BACKUP"
  fi
}

restore_local_state() {
  if [[ -n "$ENV_BACKUP" && -f "$ENV_BACKUP" ]]; then
    cp -a "$ENV_BACKUP" "$ENV_FILE"
    chmod 600 "$ENV_FILE"
  fi
  rm -rf "$SYNC_BACKUP_DIR"
}

sync_tree() {
  backup_local_state
  cd "$APP_DIR"
  "${GIT[@]}" fetch --prune "$REMOTE_NAME" "$BRANCH"
  "${GIT[@]}" reset --hard "${REMOTE_NAME}/${BRANCH}"
  # Sem -x: preserva node_modules, .next e .env (gitignored).
  "${GIT[@]}" clean -fd
  restore_local_state
}

mkdir -p "$APP_DIR"
prune_deploy_disk
acquire_deploy_lock 120

if [[ ! -d "${APP_DIR}/.git" ]]; then
  log "Git: primeiro checkout (${BRANCH}) em ${APP_DIR}"
  backup_local_state
  if [[ -z "$(find "$APP_DIR" -mindepth 1 -maxdepth 1 -print -quit 2>/dev/null)" ]]; then
    "${GIT[@]}" clone --branch "$BRANCH" --single-branch "$REMOTE_URL" "$APP_DIR"
  else
    cd "$APP_DIR"
    "${GIT[@]}" init -b "$BRANCH"
    "${GIT[@]}" remote add "$REMOTE_NAME" "$REMOTE_URL" 2>/dev/null \
      || "${GIT[@]}" remote set-url "$REMOTE_NAME" "$REMOTE_URL"
    "${GIT[@]}" fetch --prune "$REMOTE_NAME" "$BRANCH"
    "${GIT[@]}" reset --hard "${REMOTE_NAME}/${BRANCH}"
    "${GIT[@]}" clean -fd
  fi
  restore_local_state
else
  log "Git: atualizando ${BRANCH} em ${APP_DIR}"
  cd "$APP_DIR"
  "${GIT[@]}" remote set-url "$REMOTE_NAME" "$REMOTE_URL" 2>/dev/null \
    || "${GIT[@]}" remote add "$REMOTE_NAME" "$REMOTE_URL"
  sync_tree
fi

chmod +x "${APP_DIR}/deploy/vps.py" 2>/dev/null || true
log "Git sync concluído ($("${GIT[@]}" -C "$APP_DIR" rev-parse --short HEAD))"
}

# --- auto-pull ---
cmd_auto_pull() {
set -euo pipefail
# Poll na VPS: se main avançou no GitHub, puxa e faz deploy.
# Instalado como systemd timer (deploy automático).
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
BRANCH="${DEPLOY_BRANCH:-main}"
REMOTE="${DEPLOY_REMOTE:-origin}"
LOCK="/var/lock/cobranca-auto-deploy.lock"
LOG_TAG="cobranca-auto-deploy"

exec 9>"$LOCK"
if ! flock -n 9; then
  logger -t "$LOG_TAG" "já em execução — ignorando"
  exit 0
fi

cd "$APP_DIR"
export HOME="${HOME:-/root}"
git config --global --add safe.directory "$APP_DIR" 2>/dev/null || true
# Garante safe.directory mesmo sem HOME no systemd
GIT_SAFE=(git -c "safe.directory=${APP_DIR}")

if [[ ! -d .git ]]; then
  logger -t "$LOG_TAG" "sem .git em ${APP_DIR} — abortando"
  exit 1
fi

"${GIT_SAFE[@]}" fetch --prune "$REMOTE" "$BRANCH"
LOCAL=$("${GIT_SAFE[@]}" rev-parse HEAD)
REMOTE_SHA=$("${GIT_SAFE[@]}" rev-parse "refs/remotes/${REMOTE}/${BRANCH}")

if [[ "$LOCAL" == "$REMOTE_SHA" ]]; then
  exit 0
fi

ENV_FILE=".env"
ENV_BACKUP=""
SYNC_BACKUP_DIR="$(git_sync_backup_dir "$APP_DIR")"
rm -rf "$SYNC_BACKUP_DIR"
mkdir -p "$SYNC_BACKUP_DIR"
if [[ -f "$ENV_FILE" ]]; then
  ENV_BACKUP="${SYNC_BACKUP_DIR}/.env"
  cp -a "$ENV_FILE" "$ENV_BACKUP"
fi

logger -t "$LOG_TAG" "atualizando ${LOCAL:0:7} → ${REMOTE_SHA:0:7}"
"${GIT_SAFE[@]}" reset --hard "refs/remotes/${REMOTE}/${BRANCH}"

if [[ -n "$ENV_BACKUP" && -f "$ENV_BACKUP" ]]; then
  cp -a "$ENV_BACKUP" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
fi
rm -rf "$SYNC_BACKUP_DIR"

chmod +x deploy/vps.py 2>/dev/null || true
APP_DIR="$APP_DIR" python3 deploy/vps.py remote deploy
logger -t "$LOG_TAG" "deploy concluído ${REMOTE_SHA:0:7}"
}

# --- zerar ---
cmd_zerar_banco() {
set -euo pipefail
# Zera o PostgreSQL de produção, reaplica migrations e executa prisma db seed.
# Uso na VPS (com .env na raiz):
#   CONFIRMAR_ZERAR_BANCO=sim APP_DIR=/opt/cobranca-condominial bash deploy/zerar-banco-identidade.sh
set -euo pipefail

if [[ "${CONFIRMAR_ZERAR_BANCO:-}" != "sim" ]]; then
  echo "ERROR: definir CONFIRMAR_ZERAR_BANCO=sim para apagar todos os dados do banco." >&2
  exit 1
fi

APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
cd "$APP_DIR"

ENV_FILE=".env"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: falta ${ENV_FILE}" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL obrigatória" >&2
  exit 1
fi

echo "==> Parando aplicação"
systemctl stop cobranca-app.service >/dev/null 2>&1 || true

echo "==> DROP SCHEMA public CASCADE (todos os dados operacionais)"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO PUBLIC;
SQL

echo "==> Prisma generate + migrate deploy"
npx prisma generate
npx prisma migrate deploy

echo "==> Seed inicial (prisma)"
npx prisma db seed

echo "==> Banco zerado; seed inicial aplicado."
echo "==> Reiniciando aplicação"
systemctl start cobranca-app.service >/dev/null 2>&1 || true
}

cmd_reset() {
  export CONFIRMAR_ZERAR_BANCO=sim
  cmd_zerar_banco
  cmd_deploy
}

# --- sync-env (CI: secrets no ambiente → .env na VPS) ---
cmd_sync_env() {
  set -euo pipefail
  APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
  ENV_FILE="${APP_DIR}/.env"
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "==> sync-env: sem ${ENV_FILE} — ignorando"
    exit 0
  fi
  ensure_env() {
    local key="$1" val="$2"
    [[ -n "${val:-}" ]] || return 0
    if grep -qE "^${key}=" "$ENV_FILE" 2>/dev/null; then
      sed -i "s|^${key}=.*|${key}=${val}|" "$ENV_FILE"
    else
      printf '\n%s=%s\n' "$key" "$val" >>"$ENV_FILE"
    fi
  }
  ensure_env WHATSAPP_ASSISTANT_API_URL "${WHATSAPP_ASSISTANT_API_URL:-https://assistente.prestei.com}"
  ensure_env WHATSAPP_ASSISTANT_INTEGRATION_SECRET "${WHATSAPP_ASSISTANT_INTEGRATION_SECRET:-}"
  ensure_env MINUTA_GOOGLE_SCRIPT_TOKEN "${MINUTA_GOOGLE_SCRIPT_TOKEN:-}"
  if grep -qE '^MINUTA_GOOGLE_SCRIPT_WEB_APP_URL=' "$ENV_FILE" 2>/dev/null; then
    sed -i '/^MINUTA_GOOGLE_SCRIPT_WEB_APP_URL=/d' "$ENV_FILE"
    echo "==> sync-env: removido MINUTA_GOOGLE_SCRIPT_WEB_APP_URL (URL fixa no código)"
  fi
  chmod 600 "$ENV_FILE"
  echo "==> sync-env: integrações (WhatsApp/minuta) atualizadas em .env"
}

cmd_install_timer() {
  APP_DIR="${APP_DIR:-/opt/cobranca-condominial}"
  REMOTE_URL="${REMOTE_URL:-https://github.com/prestei/cobranca-condominial.git}"
  BRANCH="${DEPLOY_BRANCH:-main}"
  if [[ ! -f "${APP_DIR}/deploy/vps.py" ]]; then
    echo "ERROR: rode um deploy completo antes (falta deploy/vps.py)" >&2
    exit 1
  fi
  REMOTE_URL="$REMOTE_URL" DEPLOY_BRANCH="$BRANCH" APP_DIR="$APP_DIR" \
    python3 "${APP_DIR}/deploy/vps.py" remote git-sync
  chmod +x "${APP_DIR}/deploy/vps.py"
  write_systemd_units
  systemctl daemon-reload
  systemctl enable --now cobranca-auto-deploy.timer
  systemctl status cobranca-auto-deploy.timer --no-pager || true
  chmod +x "${APP_DIR}/deploy/backup-banco.sh" 2>/dev/null || true
  systemctl enable --now cobranca-backup-banco.timer
  systemctl status cobranca-backup-banco.timer --no-pager || true
  echo "Auto-deploy instalado (timer a cada 2 min)."
  echo "Backup PostgreSQL instalado (timer diário 19h America/Bahia)."
}

CMD="${1:-}"
shift || true
case "$CMD" in
  bootstrap) cmd_bootstrap "$@" ;;
  deploy) cmd_deploy "$@" ;;
  git-sync) cmd_git_sync "$@" ;;
  auto-pull) cmd_auto_pull "$@" ;;
  sync-env) cmd_sync_env "$@" ;;
  reset) cmd_reset "$@" ;;
  zerar-banco) cmd_zerar_banco "$@" ;;
  install-timer) cmd_install_timer "$@" ;;
  disk-guard) cmd_disk_guard "$@" ;;
  "") usage; exit 1 ;;
  *) usage; exit 1 ;;
esac
