import { DEFAULT_HORIZON_DAYS } from './capacity';
import { isValidDate, unionWindows } from './time';
import {
  DEFAULT_SETTINGS,
  type Block,
  type DayAvailability,
  type Issue,
  type PlanInput,
  type PlannerSettings,
  type TimeWindow,
} from './types';

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const fin = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const invalid = (message: string): Issue => ({ code: 'invalid-input', message });

function normalizeSettings(raw: unknown, issues: Issue[]): PlannerSettings {
  const present = isObj(raw);
  const s: Record<string, unknown> = present ? raw : {};
  if (!present) issues.push(invalid('As configurações do planejamento estão ausentes; foram usados os valores padrão.'));
  const pick = (key: string, ok: (v: unknown) => boolean, fallback: number): number => {
    if (!present) return fallback;
    const v = s[key];
    if (ok(v)) return v as number;
    issues.push(invalid(`A configuração "${key}" é inválida; foi usado o valor padrão (${fallback}).`));
    return fallback;
  };
  const out: PlannerSettings = {
    dailyCapMinutes: pick('dailyCapMinutes', (v) => fin(v) && v >= 0, DEFAULT_SETTINGS.dailyCapMinutes),
    bufferRatio: pick('bufferRatio', (v) => fin(v) && v >= 0 && v <= 1, DEFAULT_SETTINGS.bufferRatio),
    maxBlocksPerTaskPerDay: pick(
      'maxBlocksPerTaskPerDay',
      (v) => fin(v) && Number.isInteger(v) && v >= 1,
      DEFAULT_SETTINGS.maxBlocksPerTaskPerDay,
    ),
    granularity: pick('granularity', (v) => fin(v) && Number.isInteger(v) && v >= 1 && v <= 240, DEFAULT_SETTINGS.granularity),
  };
  if (present && s.horizonDays !== undefined) {
    const h = s.horizonDays;
    if (fin(h) && Number.isInteger(h) && h >= 1 && h <= 366) out.horizonDays = h;
    else issues.push(invalid(`A configuração "horizonDays" é inválida; foi usado o valor padrão (${DEFAULT_HORIZON_DAYS}).`));
  }
  return out;
}

export function normalizeBlocks(raw: unknown, label: string, issues: Issue[]): Block[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    issues.push(invalid(`A lista "${label}" é inválida e foi ignorada.`));
    return [];
  }
  const out: Block[] = [];
  for (const b of raw as unknown[]) {
    if (
      isObj(b) &&
      typeof b.taskId === 'string' &&
      isValidDate(b.date) &&
      fin(b.start) &&
      fin(b.end) &&
      b.start >= 0 &&
      b.end <= 1440 &&
      b.start < b.end
    ) {
      const block: Block & { explanation?: string } = { taskId: b.taskId, date: b.date, start: b.start, end: b.end };
      if (typeof b.explanation === 'string') block.explanation = b.explanation;
      out.push(block);
    } else {
      issues.push(invalid(`Um bloco inválido em "${label}" foi ignorado.`));
    }
  }
  return out;
}

function normalizeDays(raw: unknown, issues: Issue[]): DayAvailability[] {
  if (!Array.isArray(raw)) {
    issues.push(invalid('A disponibilidade por dia está ausente ou inválida; nenhum horário foi considerado.'));
    return [];
  }
  const byDate = new Map<string, TimeWindow[]>();
  for (const d of raw as unknown[]) {
    if (!isObj(d) || !isValidDate(d.date) || !Array.isArray(d.windows)) {
      issues.push(invalid('Um dia com data ou janelas inválidas foi ignorado.'));
      continue;
    }
    const list = byDate.get(d.date) ?? [];
    for (const w of d.windows as unknown[]) {
      if (!isObj(w) || !fin(w.start) || !fin(w.end)) {
        issues.push(invalid(`Uma janela inválida em ${d.date} foi ignorada.`));
        continue;
      }
      const start = Math.max(0, w.start);
      const end = Math.min(1440, w.end);
      if (end > start) list.push({ start, end });
    }
    byDate.set(d.date, list);
  }
  return [...byDate].map(([date, windows]) => ({ date, windows: unionWindows(windows) }));
}

/**
 * Normaliza e valida tudo que não é atividade: configurações, "agora", dias (une datas repetidas e
 * janelas sobrepostas, recorta em 0–1440) e blocos. Devolve `fatal` se não dá para planejar.
 */
export function normalizeInput(raw: PlanInput): { fatal: Issue } | { input: PlanInput; issues: Issue[] } {
  if (!isObj(raw) || !isValidDate(raw.today)) {
    return { fatal: invalid('A data de hoje é inválida (use AAAA-MM-DD); não foi possível planejar.') };
  }
  const issues: Issue[] = [];
  const settings = normalizeSettings(raw.settings, issues);
  const nowMinute = fin(raw.nowMinute) ? Math.min(1440, Math.max(0, raw.nowMinute)) : 0;
  if (!fin(raw.nowMinute)) issues.push(invalid('O horário atual é inválido; foi considerado 00:00.'));
  if (!Array.isArray(raw.tasks)) issues.push(invalid('A lista de atividades está ausente ou inválida.'));

  const input: PlanInput = {
    today: raw.today,
    nowMinute,
    days: normalizeDays(raw.days, issues),
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    locked: normalizeBlocks(raw.locked, 'locked', issues),
    settings,
  };
  if (raw.previous !== undefined) input.previous = normalizeBlocks(raw.previous, 'previous', issues);
  return { input, issues };
}
