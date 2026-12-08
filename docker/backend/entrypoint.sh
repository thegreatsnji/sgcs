#!/bin/bash
set -e

echo "A aguardar PostgreSQL..."
while ! python -c "
import socket
import os
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s.settimeout(1)
try:
    s.connect((os.environ.get('DB_HOST', 'db'), int(os.environ.get('DB_PORT', '5432'))))
    s.close()
    exit(0)
except OSError:
    exit(1)
"; do
  sleep 1
done

echo "PostgreSQL disponível."

# Só um contentor (o backend) deve aplicar migrações. Se o worker/beat também
# as correrem em paralelo, colidem ("already exists") e reiniciam.
# Defina RUN_MIGRATIONS=0 nos contentores celery: esperam até o backend terminar.
if [ "${RUN_MIGRATIONS:-1}" = "1" ]; then
  python manage.py migrate --noinput
  python manage.py seed_rbac
else
  echo "A aguardar que o backend aplique as migrações..."
  until python manage.py migrate --check >/dev/null 2>&1; do
    sleep 5
  done
  echo "Migrações em dia."
fi

if [ "$#" -gt 0 ]; then
  exec "$@"
fi

if [ "$APP_ENV" = "development" ]; then
  if [ "${SGCS_SEED_DEMO:-1}" != "0" ]; then
    python manage.py seed_demo --skip-if-present || true
  fi
  exec python manage.py runserver 0.0.0.0:8000
else
  python manage.py collectstatic --noinput
  WORKERS="${GUNICORN_WORKERS:-3}"
  MAX_REQ="${GUNICORN_MAX_REQUESTS:-1000}"
  MAX_JITTER="${GUNICORN_MAX_REQUESTS_JITTER:-100}"
  exec gunicorn config.wsgi:application \
    --bind 0.0.0.0:8000 \
    --workers "$WORKERS" \
    --timeout 120 \
    --max-requests "$MAX_REQ" \
    --max-requests-jitter "$MAX_JITTER" \
    --access-logfile - \
    --error-logfile -
fi
