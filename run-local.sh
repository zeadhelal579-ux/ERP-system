#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

children=()
cleanup(){
  for child in "${children[@]}"; do kill -TERM -- "-$child" 2>/dev/null || true; done
  wait || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM
launch(){
  local check=$1
  shift
  setsid "$@" &
  local child=$!
  children+=("$child")
  for ((i=0;i<120;i++)); do
    kill -0 "$child" || return 1
    if curl -ksS --max-time 2 -o /dev/null "$check" 2>/dev/null; then echo "$check"; return; fi
    sleep 1
  done
  echo "Service did not start at $check" >&2
  exit 1
}
if [[ -z ${ConnectionStrings__DefaultConnection:-} ]]; then
  export VITE_API_BASE_URL=""
  echo "Training factory at http://127.0.0.1:9322/?plant=large"
  cd front-deploy
  npm ci --no-audit
  npm run build
  exec node_modules/.bin/vite preview --host 127.0.0.1 --port 9322 --strictPort
fi
: "${Jwt__Key:?Set Jwt__Key}" "${Seed__SuperAdminPassword:?Set Seed__SuperAdminPassword}"
export ASPNETCORE_ENVIRONMENT=Development
npm --prefix front-end/erp-frontend ci
launch http://127.0.0.1:5182/health dotnet run --no-launch-profile --project back-end/ERP-Backend --urls http://127.0.0.1:5182
launch http://localhost:5173 npm --prefix front-end/erp-frontend run dev -- --host localhost --port 5173 --strictPort
wait -n
