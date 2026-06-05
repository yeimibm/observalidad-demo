import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    carga_baja: {
      executor: 'constant-vus',
      vus: 50,
      duration: '2m',
      exec: 'runScenario',
      tags: { scenario_name: 'Escenario 1 - Carga Baja' },
    },
    carga_media: {
      executor: 'constant-vus',
      vus: 100,
      duration: '5m',
      startTime: '2m',
      exec: 'runScenario',
      tags: { scenario_name: 'Escenario 2 - Carga Media' },
    },
    carga_alta: {
      executor: 'constant-vus',
      vus: 200,
      duration: '10m',
      startTime: '7m',
      exec: 'runScenario',
      tags: { scenario_name: 'Escenario 3 - Carga Alta' },
    },
  },
  summaryTrendStats: ['avg', 'p(95)', 'min', 'max'],
  thresholds: {
    'http_req_duration{scenario:carga_baja}': ['p(95)<10000'],
    'http_req_duration{scenario:carga_media}': ['p(95)<10000'],
    'http_req_duration{scenario:carga_alta}': ['p(95)<10000'],
    'http_req_failed{scenario:carga_baja}': ['rate<0.50'],
    'http_req_failed{scenario:carga_media}': ['rate<0.50'],
    'http_req_failed{scenario:carga_alta}': ['rate<0.50'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://api:3000';
const SCENARIOS = [
  { id: 'carga_baja', name: 'Escenario 1 - Carga Baja', users: 50, duration: '2 minutos' },
  { id: 'carga_media', name: 'Escenario 2 - Carga Media', users: 100, duration: '5 minutos' },
  { id: 'carga_alta', name: 'Escenario 3 - Carga Alta', users: 200, duration: '10 minutos' },
];

export function runScenario() {
  const rand = Math.random();

  if (rand < 0.35) {
    const res = http.get(`${BASE_URL}/`);
    check(res, { 'baseline status is 200': (r) => r.status === 200 });
  } else if (rand < 0.6) {
    const res = http.get(`${BASE_URL}/slow`);
    check(res, { 'slow status is 200': (r) => r.status === 200 });
  } else if (rand < 0.8) {
    const res = http.get(`${BASE_URL}/random-error`);
    check(res, { 'random-error status is 200 or 500': (r) => r.status === 200 || r.status === 500 });
  } else {
    const res = http.get(`${BASE_URL}/memory`);
    check(res, { 'memory status is 200': (r) => r.status === 200 });
  }

  sleep(1);
}

export function handleSummary(data) {
  const rows = SCENARIOS.map((scenario) => buildScenarioRow(data, scenario));
  const markdown = [
    '# Resultados tabulados de pruebas k6',
    '',
    '| Escenario | Usuarios | Duracion | Latencia promedio | P95 | Errores | Throughput |',
    '|---|---:|---:|---:|---:|---:|---:|',
    ...rows.map((row) => `| ${row.name} | ${row.users} | ${row.duration} | ${row.avgLatency} | ${row.p95Latency} | ${row.errorRate} | ${row.throughput} |`),
    '',
    'Notas:',
    '- Las metricas tambien se envian a Prometheus cuando k6 se ejecuta con `experimental-prometheus-rw`.',
    '- El dashboard de Grafana permite filtrar y comparar por el label `scenario`.',
    '',
  ].join('\n');

  return {
    stdout: `${markdown}\n`,
    '/results/k6-summary.json': JSON.stringify(data, null, 2),
    '/results/k6-results.md': markdown,
  };
}

function buildScenarioRow(data, scenario) {
  const duration = findMetric(data, 'http_req_duration', scenario.id);
  const failed = findMetric(data, 'http_req_failed', scenario.id);
  const requests = findMetric(data, 'http_reqs', scenario.id);

  return {
    name: scenario.name,
    users: scenario.users,
    duration: scenario.duration,
    avgLatency: formatMs(duration?.values?.avg),
    p95Latency: formatMs(duration?.values?.['p(95)']),
    errorRate: formatPercent(failed?.values?.rate),
    throughput: formatRate(requests?.values?.rate),
  };
}

function findMetric(data, metricName, scenarioId) {
  return Object.entries(data.metrics).find(([name]) => {
    return name.startsWith(metricName) && name.includes(`scenario:${scenarioId}`);
  })?.[1] || data.metrics[metricName];
}

function formatMs(value) {
  return typeof value === 'number' ? `${value.toFixed(2)} ms` : 'n/a';
}

function formatPercent(value) {
  return typeof value === 'number' ? `${(value * 100).toFixed(2)}%` : 'n/a';
}

function formatRate(value) {
  return typeof value === 'number' ? `${value.toFixed(2)} req/s` : 'n/a';
}
