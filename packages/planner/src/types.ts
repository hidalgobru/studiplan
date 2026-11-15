export type Minutes = number;
export type DateStr = string; // YYYY-MM-DD

export interface TimeWindow {
  start: Minutes;
  end: Minutes;
}

/** Disponibilidade já líquida de aulas e compromissos fixos. */
export interface DayAvailability {
  date: DateStr;
  windows: TimeWindow[];
}

export interface PlanTask {
  id: string;
  title: string;
  dueDate: DateStr;
  dueMinute: Minutes; // 1440 = fim do dia
  priority: 1 | 2 | 3; // 3 = maior
  remainingMinutes: Minutes;
  minBlock: Minutes;
  maxBlock: Minutes;
  notBefore?: DateStr;
}

export interface Block {
  taskId: string;
  date: DateStr;
  start: Minutes;
  end: Minutes;
}

export interface PlannerSettings {
  dailyCapMinutes: Minutes;
  bufferRatio: number;
  maxBlocksPerTaskPerDay: number;
  granularity: Minutes;
}

export interface PlanInput {
  today: DateStr;
  nowMinute: Minutes;
  days: DayAvailability[];
  tasks: PlanTask[];
  locked: Block[];
  previous?: Block[];
  settings: PlannerSettings;
}

export interface PlannedBlock extends Block {
  explanation: string;
}

export interface Deficit {
  taskId: string;
  missingMinutes: Minutes;
  dueDate: DateStr;
  reason: string;
}

export interface Alternative {
  kind: 'use-reserve' | 'free-time' | 'reduce-scope' | 'extend-due' | 'partial-delivery';
  taskId?: string;
  minutes?: Minutes;
  date?: DateStr;
  description: string;
}

export interface Issue {
  code: 'duplicate-id' | 'invalid-block-size' | 'invalid-effort' | 'overdue' | 'no-availability';
  taskId?: string;
  message: string;
}

export interface PlanDiff {
  kept: PlannedBlock[];
  added: PlannedBlock[];
  removed: Block[];
}

export interface PlanResult {
  blocks: PlannedBlock[];
  deficits: Deficit[];
  alternatives: Alternative[];
  issues: Issue[];
  diff?: PlanDiff;
  summary: string;
}

export const DEFAULT_SETTINGS: PlannerSettings = {
  dailyCapMinutes: 240,
  bufferRatio: 0.2,
  maxBlocksPerTaskPerDay: 2,
  granularity: 15,
};
