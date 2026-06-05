
# Utilización de Herramientas para la Observabilidad (Grafana + Prometheus + k6)

La presente demo tiene como finalidad la utilización y comprensión de herramientas que permiten definir el comportamiento de la llamada de peticiones a los endpoints de una aplicación web dado su nivel de demanda, como lo puede ser el caso de un Black Friday. Al tener muchos usuarios realizando peticiones, es importante poder tener métricas.

La siguiente arquitectura presenta el entorno en cómo estas herramientas se comunican para lanzar un resultado final que permite a un grupo de DevOps analizar a través de estas mismas su funcionamiento y el consumo de sus recursos.

## Arquitectura General

```mermaid
flowchart LR
    U[Usuario / Evaluador] --> K6[k6<br/>Pruebas de carga]

    K6 -->|HTTP requests| API[API Hono / Node.js<br/>Puerto 3000]

    API --> EP1[GET /<br/>Respuesta normal 200]
    API --> EP2[GET /slow<br/>Demora 3-5 segundos]
    API --> EP3[GET /random-error<br/>Error 500 aleatorio 30%]
    API --> EP4[GET /memory<br/>Fuga progresiva de memoria]
    API --> METRICS[GET /metrics<br/>Métricas Prometheus]

    PROM[Prometheus<br/>Scrape cada 5s] -->|Scrape /metrics| METRICS
    K6 -->|Remote write<br/>métricas de prueba| PROM

    GRAF[Grafana<br/>Dashboards] -->|Consulta PromQL| PROM

    GRAF --> D1[Dashboard API<br/>Uptime, CPU, RAM, Event Loop]
    GRAF --> D2[Dashboard k6<br/>Latencia, P95, Errores, Throughput]
```

## Evidencias

![Arquitectura General](image.png)

---

![Dashboard Grafana](image-1.png)

## Análisis de Resultados

A partir de estas imágenes, se puede analizar un diagnóstico general del sistema por medio de paneles por parte de Grafana:

### Panel 1: Disponibilidad del servicio (Uptime)

Evalúa la disponibilidad del sistema al estar levantado en todo momento a pesar de errores generados o ralentización por parte de los endpoints. La aplicación siempre se mantuvo firme y no llegó a colapsar.

### Consumo de CPU en tiempo real

Muestra los picos altos donde los usuarios realizan una petición masiva a los endpoints que requieren procesamiento o que simulan demoras, y caídas bajas que permiten que el sistema mantenga su estabilidad y responda de inmediato sin consumir recursos elevados de CPU.

### Uso de memoria residente (RAM)

Este panel muestra caídas repentinas en las que existe una acumulación de presión sobre la memoria, lo que obliga al sistema a gastar ciclos de procesamiento limpiando la RAM constantemente.

### Lag del Event Loop de Node.js

Dadas sus gráficas, se puede observar que al tener múltiples peticiones a endpoints como `/slow` o una saturación en `/memory`, puede causar que todo el funcionamiento colapse, lo cual degrada la experiencia de usuario (UX).

# Conclusión

Al conocer y poner en práctica el uso de estas herramientas corriendo en contenedores de forma local, hace que se deba considerar más lo que se desarrolla no solo como algo que funciona, sino evaluar cómo se comportará toda una infraestructura web al recibir constantemente peticiones.

Es por ello que también se necesitan otros métodos que amortigüen este tipo de casos como lo puede ser la implementación de memoria caché. Implementar el uso de Redis para disminuir el recurso de la CPU y mantener el Event Loop cercano a 0 ms, ya que las respuestas lentas pueden consultarse desde la memoria caché.

De igual forma, el uso de un Balanceador de Carga permite distribuir el tráfico y así evitar que determinados endpoints colapsen toda una infraestructura.