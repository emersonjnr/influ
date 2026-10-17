#!/usr/bin/env bash
# Roda todos os testes de ponta a ponta. Antes de cada um, o banco volta para a demo (os testes mudam dados).
# Uso: com o app rodando em http://localhost:3000 →  bash tests/e2e/run.sh   (só um: bash tests/e2e/run.sh e2e10)
set -u
cd "$(dirname "$0")/../.."
export PGPASSWORD="${PGPASSWORD:-postgres}"
mkdir -p tests/e2e/out
fail=0
for t in tests/e2e/*${1:-e2e}*.py; do
  case "$(basename "$t")" in e2e*) ;; *) continue ;; esac
  name=$(basename "$t" .py)
  npm run -s db:seed > /dev/null 2>&1 || { echo "❌ seed falhou"; exit 1; }
  echo "▶ $name"
  if python3 "$t" > "tests/e2e/out/$name.log" 2>&1 && ! grep -q "ERROS JS: \[" "tests/e2e/out/$name.log"; then
    echo "  ✅ ok"
  else
    echo "  ❌ falhou — últimas linhas:"; tail -15 "tests/e2e/out/$name.log" | sed 's/^/     /'; fail=1
  fi
done
exit $fail
