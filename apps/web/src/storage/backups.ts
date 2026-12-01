// Nomes das cópias em backups/ e quais apagar.
import { BACKUP_DIR } from './folder';

const KEEP_NEWEST = 20;
const KEEP_DAYS = 30;
/** Só as cópias periódicas entram na limpeza; "conflito" e "corrompido" ficam para a pessoa decidir. */
const ROTATING = /^studiplan-(\d{8})-\d{6}\.json$/;

const two = (n: number) => String(n).padStart(2, '0');
const dayStamp = (d: Date) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;

export function stampName(prefix: 'studiplan' | 'corrompido' | 'conflito' | 'importacao', now: Date): string {
  const time = `${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
  return `${BACKUP_DIR}/${prefix}-${dayStamp(now)}-${time}.json`;
}

/** Mantém as 20 mais recentes e a última de cada um dos últimos 30 dias. */
export function backupsToDelete(names: string[], now: Date): string[] {
  const newestFirst = names.filter((n) => ROTATING.test(n)).sort().reverse();
  const keep = new Set(newestFirst.slice(0, KEEP_NEWEST));
  const cutoff = dayStamp(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (KEEP_DAYS - 1)));
  const seenDays = new Set<string>();
  for (const name of newestFirst) {
    const day = ROTATING.exec(name)![1]!;
    if (day >= cutoff && !seenDays.has(day)) {
      seenDays.add(day);
      keep.add(name);
    }
  }
  return newestFirst.filter((n) => !keep.has(n));
}
