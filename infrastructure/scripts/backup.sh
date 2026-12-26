#!/usr/bin/env bash
# Cópia do banco em formato custom do pg_dump. Uso: infrastructure/scripts/backup.sh [pasta]
# BACKUP_KEEP: quantas cópias manter (padrão 14). PG_SERVICE: serviço do compose (padrão postgres).
set -euo pipefail
cd "$(dirname "$0")/../.."
dir="${1:-backups}"; keep="${BACKUP_KEEP:-14}"; service="${PG_SERVICE:-postgres}"
compose=(docker compose); [[ "$service" == *-dev ]] && compose+=(-f docker-compose.dev.yml)
mkdir -p "$dir"
file="$dir/throne-$(date -u +%Y%m%dT%H%M%SZ).dump"
trap 'rm -f "$file.partial"' EXIT
"${compose[@]}" exec -T "$service" pg_dump -U throne -d throne --format=custom --no-owner > "$file.partial"
mv "$file.partial" "$file"
echo "Backup gravado em $file ($(du -h "$file" | cut -f1))"
# remove só arquivos criados por este script, além dos $keep mais recentes
ls -1t "$dir"/throne-*.dump | tail -n +"$((keep + 1))" | while IFS= read -r old; do rm -- "$old"; echo "Removido $old"; done
