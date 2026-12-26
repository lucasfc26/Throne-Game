#!/usr/bin/env bash
# Substitui o banco pelo conteúdo de um backup. Uso: infrastructure/scripts/restore.sh arquivo.dump [--sim]
set -euo pipefail
file="$(realpath "${1:?informe o arquivo .dump}")"
cd "$(dirname "$0")/../.."
service="${PG_SERVICE:-postgres}"
compose=(docker compose); [[ "$service" == *-dev ]] && compose+=(-f docker-compose.dev.yml)
[[ -s "$file" ]] || { echo "Arquivo vazio ou inexistente: $file" >&2; exit 1; }
if [[ "${2:-}" != "--sim" ]]; then
  read -r -p "Isto APAGA o banco atual do serviço '$service'. Digite 'restaurar' para continuar: " answer
  [[ "$answer" == "restaurar" ]] || { echo "Cancelado."; exit 1; }
fi
[[ "$service" == postgres ]] && "${compose[@]}" stop server
# uma transação só: se algo falhar, o banco atual permanece como estava
"${compose[@]}" exec -T "$service" pg_restore -U throne -d throne --clean --if-exists --no-owner --single-transaction --exit-on-error < "$file"
# prazos e salas do momento anterior não valem para o banco restaurado
"${compose[@]}" exec -T "${service/postgres/redis}" redis-cli FLUSHDB > /dev/null
[[ "$service" == postgres ]] && "${compose[@]}" up -d server
echo "Banco restaurado de $file"
