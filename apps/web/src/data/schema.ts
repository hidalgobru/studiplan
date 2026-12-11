// Formato do studiplan.json. Os tipos do app são derivados daqui (z.infer), então há um só lugar para mudar.
import type { AvailabilityException, Commitment, WeeklyRule } from '@studiplan/planner';
import { z } from 'zod';

export const SCHEMA_VERSION = 1;

const id = z.string().min(1);
const date = z.iso.date(); // YYYY-MM-DD que existe no calendário
const instant = z.iso.datetime(); // instante em UTC
const minute = z.number().int().min(0).max(1440); // minutos desde 00:00
const weekday = z.number().int().min(0).max(6); // 0 = domingo
const positive = z.number().int().positive();

const endsAfterStart = (x: { start?: number; end?: number }) => x.start === undefined || x.end === undefined || x.end > x.start;

const period = z
  .object({ id, name: z.string().min(1), startDate: date, endDate: date })
  .refine((p) => p.endDate > p.startDate);

const material = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('file'), id, name: z.string(), path: z.string() }),
  z.object({ kind: z.literal('link'), id, title: z.string(), url: z.string() }),
]);

const course = z.object({
  id,
  periodId: id.nullable(),
  name: z.string().min(1),
  color: z.string(),
  professor: z.string(),
  materials: z.array(material),
  archivedAt: instant.nullable(),
});

const commitment = z
  .object({
    id,
    title: z.string(),
    kind: z.enum(['class', 'other']),
    start: minute,
    end: minute,
    weekdays: z.array(weekday).optional(),
    date: date.optional(),
    from: date.optional(),
    until: date.optional(),
    courseId: id.optional(),
  })
  .refine(endsAfterStart) satisfies z.ZodType<Commitment>;

const availabilityRule = z.object({ weekday, start: minute, end: minute }).refine(endsAfterStart) satisfies z.ZodType<WeeklyRule>;

const availabilityException = z
  .object({ date, kind: z.enum(['blocked', 'extra']), start: minute.optional(), end: minute.optional() })
  .refine(endsAfterStart) satisfies z.ZodType<AvailabilityException>;

const task = z.object({
  id,
  courseId: id.nullable(),
  title: z.string().min(1),
  kind: z.enum(['assignment', 'exam', 'seminar', 'other']),
  dueDate: date,
  dueMinute: minute,
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]), // 3 = maior
  estimatedMinutes: positive,
  status: z.enum(['open', 'completed', 'dropped']),
  createdAt: instant,
  completedAt: instant.nullable(),
});

const block = z
  .object({
    id,
    taskId: id,
    date,
    start: minute,
    end: minute,
    explanation: z.string(),
    noMargin: z.boolean().optional(),
    status: z.enum(['planned', 'done', 'conflict']),
    locked: z.boolean(),
  })
  .refine(endsAfterStart);

const executionLog = z.object({ id, blockId: id, taskId: id, minutes: positive, loggedAt: instant, undoneAt: instant.nullable() });
const estimateRevision = z.object({ id, taskId: id, minutes: positive, createdAt: instant });

const settings = z.object({
  dailyCapMinutes: positive.max(1440),
  bufferRatio: z.number().min(0).max(0.9),
  horizonDays: positive.max(366),
  marginMinutes: z.number().int().min(0),
  /** Ausente nos arquivos antigos: vale segunda (ver weekStartOf). */
  weekStart: z.union([z.literal(0), z.literal(1)]).optional(),
});

/** Lista sem ids repetidos. */
const listById = <T extends z.ZodType<{ id: string }>>(item: T) =>
  z.array(item).refine((items) => new Set(items.map((i) => (i as { id: string }).id)).size === items.length);

const appData = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  periods: listById(period),
  courses: listById(course),
  commitments: listById(commitment),
  availabilityRules: z.array(availabilityRule),
  availabilityExceptions: z.array(availabilityException),
  tasks: listById(task),
  blocks: listById(block),
  executionLogs: listById(executionLog),
  estimateRevisions: listById(estimateRevision),
  settings,
  onboardingCompletedAt: instant.nullable(),
  lastPlannedOn: date.nullable(),
});

export type AppData = z.infer<typeof appData>;
export type Period = z.infer<typeof period>;
export type Course = z.infer<typeof course>;
export type Material = z.infer<typeof material>;
export type StoredCommitment = z.infer<typeof commitment>;
export type Task = z.infer<typeof task>;
export type StoredBlock = z.infer<typeof block>;
export type ExecutionLog = z.infer<typeof executionLog>;
export type EstimateRevision = z.infer<typeof estimateRevision>;

/** 0 = a semana começa no domingo; 1 = na segunda (padrão). */
export type WeekStart = 0 | 1;

export const weekStartOf = (data: AppData): WeekStart => data.settings.weekStart ?? 1;

export function emptyData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    periods: [],
    courses: [],
    commitments: [],
    availabilityRules: [],
    availabilityExceptions: [],
    tasks: [],
    blocks: [],
    executionLogs: [],
    estimateRevisions: [],
    settings: { dailyCapMinutes: 240, bufferRatio: 0.2, horizonDays: 14, marginMinutes: 1440 },
    onboardingCompletedAt: null,
    lastPlannedOn: null,
  };
}

export type ParseResult = { kind: 'ok'; data: AppData } | { kind: 'invalid' } | { kind: 'newer' };

export function parseData(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'invalid' };
  }
  const version = (raw as { schemaVersion?: unknown } | null)?.schemaVersion;
  // Arquivo de uma versão mais nova do app: não entendemos, então não mexemos.
  if (typeof version === 'number' && version > SCHEMA_VERSION) return { kind: 'newer' };
  // Quando existir a versão 2, a migração das antigas entra aqui, antes da validação.
  const result = appData.safeParse(raw);
  // Devolvemos o objeto lido (não o do Zod, que descarta campos desconhecidos): assim, uma versão antiga do app
  // não apaga o que uma mais nova acrescentou. Por isso o esquema não pode ter transformações nem valores padrão.
  return result.success ? { kind: 'ok', data: raw as AppData } : { kind: 'invalid' };
}

export const serializeData = (data: AppData): string => `${JSON.stringify(data, null, 2)}\n`;
