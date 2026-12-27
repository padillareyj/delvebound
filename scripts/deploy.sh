#!/usr/bin/env bash
# Deploy Delvebound from this WSL checkout to production.
#
# Usage (from the repo root, or anywhere):
#   ./scripts/deploy.sh                 # build UI, rsync, composer, migrate, clear caches
#   ./scripts/deploy.sh --dry-run       # show what rsync would send
#   ./scripts/deploy.sh --skip-build    # reuse existing public/build
#   ./scripts/deploy.sh --skip-migrate  # code + composer only
#   ./scripts/deploy.sh --grants        # also re-apply database/sql/grants_web.sql
#
# Override connection with env vars if needed:
#   DEPLOY_SSH=rpadilla@cfcthai.org
#   DEPLOY_PATH=/var/www/delvebound.stratumin.com
#   DEPLOY_USER=delvebound

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SSH_HOST="${DEPLOY_SSH:-rpadilla@cfcthai.org}"
REMOTE_PATH="${DEPLOY_PATH:-/var/www/delvebound.stratumin.com}"
APP_USER="${DEPLOY_USER:-delvebound}"

DRY_RUN=0
SKIP_BUILD=0
SKIP_MIGRATE=0
APPLY_GRANTS=0

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --skip-build) SKIP_BUILD=1 ;;
    --skip-migrate) SKIP_MIGRATE=1 ;;
    --grants) APPLY_GRANTS=1 ;;
    -h|--help)
      sed -n '2,16p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

remote() {
  ssh -o BatchMode=yes -o ConnectTimeout=15 "$SSH_HOST" "$@"
}

as_app() {
  # Run a command on the server as the app user, in the site directory.
  # Pass the whole remote script as one safely-quoted argument to bash -lc.
  local script
  printf -v script 'cd %q && %s' "$REMOTE_PATH" "$*"
  remote sudo -u "$APP_USER" -H bash -lc "$(printf '%q' "$script")"
}

echo "==> Deploy target: ${SSH_HOST}:${REMOTE_PATH} (app user ${APP_USER})"

# --- frontend (no Node on the server) -----------------------------------------
if [[ "$SKIP_BUILD" -eq 0 ]]; then
  echo "==> npm run build (local)"
  (cd "$ROOT" && npm run build)
else
  if [[ ! -f "$ROOT/public/build/manifest.json" ]]; then
    echo "public/build/manifest.json missing; run without --skip-build" >&2
    exit 1
  fi
  echo "==> Skipping UI build (using existing public/build)"
fi

# --- rsync --------------------------------------------------------------------
RSYNC_FLAGS=(-az --delete --human-readable --info=stats1)
if [[ "$DRY_RUN" -eq 1 ]]; then
  RSYNC_FLAGS+=(--dry-run --itemize-changes)
  echo "==> DRY RUN — nothing will be written on the server"
fi

EXCLUDES=(
  --exclude '.git/'
  --exclude '.env'
  --exclude '.env.*'
  --exclude 'node_modules/'
  --exclude 'vendor/'
  --exclude '_legacy/'
  --exclude 'storage/logs/'
  --exclude 'storage/framework/cache/'
  --exclude 'storage/framework/sessions/'
  --exclude 'storage/framework/views/'
  --exclude 'storage/pail/'
  --exclude '.phpunit.result.cache'
  --exclude '.phpunit.cache/'
  --exclude 'auth.json'
  --exclude 'tests/'
  --exclude 'phpunit.xml'
  --exclude 'public/hot'
  --exclude 'public/storage'
  --exclude '.idea/'
  --exclude '.vscode/'
  --exclude '.fleet/'
  --exclude '.zed/'
  --exclude '.DS_Store'
)

echo "==> rsync → ${SSH_HOST}:${REMOTE_PATH}/"
rsync "${RSYNC_FLAGS[@]}" "${EXCLUDES[@]}" \
  --rsync-path="sudo rsync" \
  -e "ssh -o BatchMode=yes -o ConnectTimeout=15" \
  "$ROOT"/ "${SSH_HOST}:${REMOTE_PATH}/"

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "==> Dry run finished. Re-run without --dry-run to deploy."
  exit 0
fi

# --- ownership / writable dirs ------------------------------------------------
echo "==> Fix ownership and storage perms"
remote "sudo chown -R ${APP_USER}:${APP_USER} $(printf '%q' "$REMOTE_PATH") \
  && sudo chmod -R ug+rwX $(printf '%q' "$REMOTE_PATH")/storage $(printf '%q' "$REMOTE_PATH")/bootstrap/cache"

# --- composer (server has PHP 8.3; lockfile targets 8.2+) ---------------------
echo "==> composer install --no-dev"
as_app "composer install --no-dev --optimize-autoloader --no-interaction"

# --- migrations ---------------------------------------------------------------
if [[ "$SKIP_MIGRATE" -eq 0 ]]; then
  echo "==> php artisan migrate --database=admin --force"
  as_app "php artisan migrate --database=admin --force"
else
  echo "==> Skipping migrate"
fi

# --- optional web grants ------------------------------------------------------
if [[ "$APPLY_GRANTS" -eq 1 ]]; then
  echo "==> Applying database/sql/grants_web.sql"
  remote "sudo mysql < $(printf '%q' "$REMOTE_PATH")/database/sql/grants_web.sql"
fi

# --- caches -------------------------------------------------------------------
echo "==> Clear Laravel caches"
as_app "php artisan optimize:clear"

# --- sanity -------------------------------------------------------------------
VERSION="$(as_app "php artisan --version")"
echo "==> Done. ${VERSION}"
echo "    Site: https://delvebound.stratumin.com/"
