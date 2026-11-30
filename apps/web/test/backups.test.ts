// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { backupsToDelete, stampName } from '../src/storage/backups';

const now = new Date(2026, 10, 30, 18, 0, 0); // hora local
const nameAt = (d: Date) => stampName('studiplan', d).replace('backups/', '');
const daysAgo = (n: number) => new Date(2026, 10, 30 - n, 12, 0, 0);

describe('cópias de segurança', () => {
  it('o nome usa a hora local', () => {
    expect(stampName('conflito', new Date(2026, 0, 5, 7, 8, 9))).toBe('backups/conflito-20260105-070809.json');
  });
  it('com 30 cópias do mesmo dia apaga as 10 mais antigas', () => {
    const names = Array.from({ length: 30 }, (_, i) => nameAt(new Date(2026, 10, 30, 10, i, 0)));
    expect(backupsToDelete([...names].reverse(), now).sort()).toEqual(names.slice(0, 10));
  });
  it('com uma cópia por dia mantém as dos últimos 30 dias', () => {
    const names = Array.from({ length: 60 }, (_, i) => nameAt(daysAgo(i)));
    expect(backupsToDelete(names, now).sort()).toEqual(names.slice(30).sort());
  });
  it('guarda a última de cada dia mesmo fora das 20 mais recentes', () => {
    const old = [nameAt(new Date(2026, 10, 10, 9, 0, 0)), nameAt(new Date(2026, 10, 10, 20, 0, 0))];
    const recent = Array.from({ length: 20 }, (_, i) => nameAt(new Date(2026, 10, 30, 10, i, 0)));
    expect(backupsToDelete([...old, ...recent], now)).toEqual([old[0]]);
  });
  it('nunca apaga cópias de conflito, corrompidas ou arquivos de outro nome', () => {
    const others = ['conflito-20200101-000000.json', 'corrompido-20200101-000000.json', 'notas.txt', 'studiplan-antigo.json'];
    expect(backupsToDelete(others, now)).toEqual([]);
  });
});
