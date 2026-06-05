# Reporte tecnico: rendimiento y observabilidad



## URLs del entorno

| Componente | URL | Uso |
|---|---|---|
| API | http://localhost:3000 | Endpoints bajo prueba |
| Prometheus | http://localhost:9090 | Consultas PromQL y targets |
| Grafana | http://localhost:3001 | Evidencias graficas de dashboards |
| Dashboard API | http://localhost:3001/d/node-api-observability | CPU, RAM, uptime y event loop |
| Dashboard k6 | http://localhost:3001/d/k6-scenarios-observability | Latencia, P95, errores y throughput por escenario |

Credenciales Grafana: `admin` / `admin`.

## Escenarios k6

| Escenario | Usuarios | Duracion | Metricas registradas |
|---|---:|---:|---|
| Escenario 1 - Carga Baja | 50 | 2 minutos | Latencia promedio, P95, errores, throughput |
| Escenario 2 - Carga Media | 100 | 5 minutos | Latencia promedio, P95, errores, throughput |
| Escenario 3 - Carga Alta | 200 | 10 minutos | Latencia promedio, P95, errores, throughput |

Para ejecutar:

```powershell
docker compose up -d api prometheus grafana
docker compose --profile loadtest run --rm k6
```

La fuga de memoria se controla con `MEMORY_LEAK_CHUNK_KB=64` en `docker-compose.yml`. Esto conserva el comportamiento de fuga progresiva, pero evita que la API agote el heap demasiado rapido durante la demostracion.

Al finalizar, k6 genera:

- `reports/k6-results.md`
- `reports/k6-summary.json`

## Evidencias graficas de los dashboards

Tomar capturas de Grafana durante o despues de la prueba:

- Dashboard `Node API Observability - Soak Test`: uptime, CPU, RAM y event loop lag.
- Dashboard `k6 Scenarios - Performance Results`: latencia promedio, P95, errores, throughput y VUs activos.

## Resultados tabulados de las pruebas k6

Usar la tabla generada automaticamente en `reports/k6-results.md`. Si se requiere consulta manual, usar Prometheus/Grafana con:

- Latencia promedio: `k6_http_req_duration_seconds_avg`
- P95: `k6_http_req_duration_seconds_p95`
- Errores: `k6_http_req_failed_rate`
- Throughput: `rate(k6_http_reqs_total[1m])`

## Analisis de bottlenecks identificados

| Bottleneck | Evidencia esperada | Impacto |
|---|---|---|
| Latencia del endpoint lento | P95 alto en `/slow` y aumento de `http_req_duration` | Degrada experiencia y reduce throughput |
| Fuga de memoria | Crecimiento sostenido de `process_resident_memory_bytes` | Riesgo de OOM, reinicios o colapso |
| Saturacion del event loop | Incremento de `nodejs_eventloop_lag_seconds` | Respuestas tardias incluso en endpoints simples |
| Errores aleatorios | `k6_http_req_failed_rate` y respuestas 500 en `/random-error` | Menor confiabilidad bajo carga |

## Propuesta de optimizacion justificada

1. Balanceador de carga
   - Justificacion: distribuir solicitudes entre multiples replicas de la API reduce saturacion por instancia y amortigua picos de 100-200 usuarios.
   - Evidencia asociada: throughput limitado, P95 creciente y CPU/event loop altos en una sola instancia.

2. Cache con Redis
   - Justificacion: cachear respuestas o resultados de operaciones costosas reduce llamadas repetitivas y protege endpoints lentos.
   - Evidencia asociada: latencia alta en `/slow` y P95 degradado bajo carga media/alta.

3. Auto Scaling y refactorizacion
   - Justificacion: escalar replicas por CPU/RAM/latencia permite responder a carga alta; refactorizar elimina fugas globales y trabajo pesado en el hilo principal.
   - Evidencia asociada: crecimiento sostenido de RAM, event loop lag y posible degradacion progresiva durante escenarios largos.

## Conclusiones tecnicas y lecciones aprendidas

- Un stack de observabilidad lineal permite correlacionar sintomas de usuario con recursos internos del proceso.
- k6 mide la experiencia externa: latencia, P95, errores y throughput.
- Prometheus y Grafana explican la causa probable: CPU, memoria residente, event loop y disponibilidad.
- La optimizacion debe priorizar primero estabilidad de memoria y event loop, luego distribucion de carga y cache.
