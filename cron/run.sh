#!/bin/sh
# Lo corre Railway dos veces al día (cron "17 9,22 * * *", hora UTC):
# - 9:17 UTC (5:17 a.m. en RD): avisos diarios, reporte diario, el semanal los lunes y el mensual el día 1.
# - 22:17 UTC (6:17 p.m. en RD): los viernes, recibos de técnicos con los días validados de la semana.
set -u
: "${CRON_SECRET:?falta CRON_SECRET}"
: "${APP_URL:?falta APP_URL}"
APP_URL="${APP_URL%/}"
fallos=0

llamar() {
	echo "== $1 $2"
	status=$(curl -sS -o /tmp/respuesta.json -w '%{http_code}' -X "$1" -H "x-cron-secret: $CRON_SECRET" "$APP_URL$2") || status=000
	echo "HTTP $status"
	cat /tmp/respuesta.json 2>/dev/null; echo
	[ "$status" = 200 ] || fallos=$((fallos + 1))
}

if [ "$(date -u +%H)" -ge 18 ]; then
	# Corrida de la tarde: solo los viernes (la API también revisa que sea viernes en RD).
	[ "$(date -u +%u)" = 5 ] && llamar POST /api/cron/recibos-semana
else
	llamar GET /api/cron/alerts
	llamar POST '/api/cron/reports?frequency=daily'
	[ "$(date -u +%u)" = 1 ] && llamar POST '/api/cron/reports?frequency=weekly'
	[ "$(date -u +%d)" = 01 ] && llamar POST '/api/cron/reports?frequency=monthly'
fi

[ "$fallos" = 0 ] || { echo "Fallaron $fallos llamadas"; exit 1; }
echo "Listo"
