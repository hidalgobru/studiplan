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
  /** Folga preferida antes do prazo (padrão 0). É preferência: nunca gera déficit. */
  marginMinutes?: Minutes;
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
  /** Quantos dias à frente planejar (padrão 14). Atividades com prazo além disso são planejadas em parte. */
  horizonDays?: number;
}

export interface PlanInput {
  today: DateStr;
  nowMinute: Minutes;
  days: DayAvailability[];
  tasks: PlanTask[];
  /**
   * Blocos que não podem mudar (fixados pelo usuário ou em andamento). Contrato:
   * - ocupam a agenda e contam para o teto diário do dia em que estão;
   * - só os que ainda não terminaram (data futura, ou hoje com fim depois de `nowMinute`) reduzem o
   *   esforço da atividade: `remainingMinutes` já deve vir líquido do tempo CONCLUÍDO.
   */
  locked: Block[];
  /** Blocos do plano aceito anterior, para o replanejamento estável. */
  previous?: Block[];
  settings: PlannerSettings;
}

export interface PlannedBlock extends Block {
  explanation: string;
  /** Presente quando o bloco cai dentro da folga antes do prazo. */
  noMargin?: boolean;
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
  code: 'duplicate-id' | 'invalid-block-size' | 'invalid-effort' | 'invalid-input' | 'overdue' | 'no-availability';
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
  /** Esforço de atividades com prazo além do horizonte que ainda não foi planejado (não é déficit). */
  deferred: Array<{ taskId: string; minutes: Minutes }>;
  diff?: PlanDiff;
  /** Atividades com algum bloco sem folga (ids ordenados, sem repetição). */
  noMargin: string[];
  summary: string;
}

export const DEFAULT_SETTINGS: Readonly<PlannerSettings> = Object.freeze({
  dailyCapMinutes: 240,
  bufferRatio: 0.2,
  maxBlocksPerTaskPerDay: 2,
  granularity: 15,
});
