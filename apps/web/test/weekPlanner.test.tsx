// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppData } from '../src/data/schema';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { memoryStore } from './helpers';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 2, 10, 0)); // quarta
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const text = () => document.body.textContent ?? '';
const cell = (day: string, from = '16:00', to = '16:30', suffix = '') =>
  screen.getByRole('button', { name: `${day}, ${from} às ${to}${suffix}` });
const paint = (day: string) => fireEvent.click(cell(day), { detail: 0 });

function open(extra: Partial<AppData> = {}) {
  const store = memoryStore({ onboardingCompletedAt: '2026-11-30T12:00:00.000Z', ...extra });
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
  press('Configurações');
  fireEvent.click(screen.getByRole('tab', { name: 'Horários para estudar' }));
  return store;
}

describe('grade por semana', () => {
  it('mostra a semana com datas', () => {
    open();
    expect(screen.getByRole('heading', { level: 4, name: '30/11 – 06/12' })).toBeTruthy();
    expect(text()).toContain('Clique para marcar ou desmarcar; arraste para marcar vários de uma vez.');
  });
  it('com a semana começando no domingo, a grade começa no domingo', () => {
    open({ settings: { dailyCapMinutes: 240, bufferRatio: 0.2, horizonDays: 14, marginMinutes: 1440, weekStart: 0 } });
    expect(screen.getByRole('heading', { level: 4, name: '29/11 – 05/12' })).toBeTruthy();
    expect(cell('domingo, 29/11')).toBeTruthy();
  });
  it('controles e avisos ficam no painel da semana', () => {
    open();
    const side = () => within(screen.getByRole('complementary', { name: 'Semana e avisos' }));
    for (const name of ['Próxima semana', 'Hoje', 'Mostrar madrugada']) expect(side().getByRole('button', { name })).toBeTruthy();
    expect(side().getByText(/livres nesta semana/)).toBeTruthy();
    paint('quinta, 03/12');
    expect(side().getByRole('button', { name: 'Salvar só nesta semana' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^quinta, 03\/12, 05:00/ })).toBeNull();
    fireEvent.click(side().getByRole('button', { name: 'Mostrar madrugada' }));
    expect(screen.getByRole('button', { name: /^quinta, 03\/12, 05:00/ })).toBeTruthy();
  });
  it('marcar não grava até salvar; só nesta semana', () => {
    const store = open();
    paint('quarta, 02/12');
    expect(store.data.availabilityExceptions).toEqual([]);
    expect(text()).toContain('1 mudança não salva');
    press('Salvar só nesta semana');
    expect(store.data.availabilityExceptions).toEqual([{ date: '2026-12-02', kind: 'extra', start: 960, end: 990 }]);
    expect(text()).toContain('Horários salvos para esta semana.');
    press('Próxima semana');
    expect(cell('quarta, 09/12').getAttribute('aria-pressed')).toBe('false');
  });
  it('salvar para todas as semanas muda a rotina', () => {
    const store = open();
    paint('quarta, 02/12');
    press('Salvar para todas as semanas');
    expect(store.data.availabilityRules).toEqual([{ weekday: 3, start: 960, end: 990 }]);
    expect(text()).toContain('Horários salvos para todas as semanas.');
    press('Próxima semana');
    expect(cell('quarta, 09/12').getAttribute('aria-pressed')).toBe('true');
  });
  it('marcar e desmarcar não deixa pendência; Descartar desfaz', () => {
    open();
    paint('quarta, 02/12');
    fireEvent.click(cell('quarta, 02/12', '16:00', '16:30', ', não salvo'), { detail: 0 });
    expect(screen.queryByRole('button', { name: 'Salvar só nesta semana' })).toBeNull();
    paint('quarta, 02/12');
    press('Descartar');
    expect(cell('quarta, 02/12').getAttribute('aria-pressed')).toBe('false');
  });
  it('com pendência, trava as setas e avisa ao sair', () => {
    open();
    paint('quarta, 02/12');
    expect(button('Próxima semana').disabled).toBe(true);
    expect(button('Hoje').disabled).toBe(true);
    press('Início');
    expect(text()).toContain('Há alterações não salvas nesta tela.');
  });
  it('dia passado não se salva só nesta semana', () => {
    open();
    paint('terça, 01/12');
    expect(button('Salvar só nesta semana').disabled).toBe(true);
    paint('quinta, 03/12');
    expect(button('Salvar só nesta semana').disabled).toBe(false);
    expect(text()).toContain('Dias que já passaram só mudam ao salvar para todas as semanas.');
  });
  it('semana passada é só consulta', () => {
    open();
    press('Semana anterior');
    paint('quarta, 25/11');
    expect(text()).toContain('Semanas passadas são só para consulta');
    expect(screen.queryByRole('button', { name: 'Descartar' })).toBeNull();
    press('Hoje');
    expect(screen.getByRole('heading', { level: 4, name: '30/11 – 06/12' })).toBeTruthy();
  });
  it('voltar à rotina remove os ajustes da semana', () => {
    const store = open({ availabilityExceptions: [{ date: '2026-12-03', kind: 'extra', start: 480, end: 510 }] });
    expect(text()).toContain('Esta semana tem ajustes próprios.');
    press('Voltar à rotina');
    expect(store.data.availabilityExceptions).toEqual([]);
  });
  it('o total é o da semana mostrada, sem os compromissos', () => {
    open({
      availabilityRules: [{ weekday: 3, start: 960, end: 1080 }],
      availabilityExceptions: [{ date: '2026-12-03', kind: 'extra', start: 480, end: 540 }],
      commitments: [{ id: 'c', title: 'x', kind: 'other', date: '2026-12-02', start: 960, end: 990 }],
    });
    expect(text()).toContain('2 h 30 livres nesta semana');
  });
});
