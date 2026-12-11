// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { AppData } from '../src/data/schema';
import { todayOf } from '../src/domain/clock';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { memoryStore } from './helpers';

afterEach(cleanup);

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const pick = (name: string) => userEvent.click(screen.getByRole('radio', { name }));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const checked = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name }).checked;
const text = () => document.body.textContent ?? '';

const inDays = (n: number) => todayOf(new Date(Date.now() + n * 86_400_000));
const rules = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 0, end: 1440 }));
const course = { id: 'c', periodId: null, name: 'Cálculo', color: '#5b3cc4', professor: 'Ana', materials: [], archivedAt: null };

async function open(extra: Partial<AppData> = {}) {
  const store = memoryStore({ onboardingCompletedAt: '2026-11-30T12:00:00.000Z', courses: [course], availabilityRules: rules, ...extra });
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
  await click('+ Nova atividade');
  return store;
}

describe('nova atividade', () => {
  it('os campos seguem a ordem do desenho', async () => {
    await open();
    expect(screen.getByRole('heading', { level: 2, name: 'Atividades' })).toBeTruthy();
    const order = [...document.querySelectorAll('form legend, form label[for], form summary, form button[type=submit]')].map(
      (el) => el.textContent,
    );
    expect(order).toEqual(['Tipo', 'Título', 'Matéria', 'Data do prazo', 'Hora (opcional)', 'Quanto tempo você quer separar para estudar para isso?', 'Mais opções', 'Prioridade', 'Salvar e planejar']);
  });
  it('o professor aparece ao escolher a matéria, só para leitura', async () => {
    await open();
    expect(screen.queryByLabelText('Professor')).toBeNull();
    fill('Matéria', 'c');
    expect(screen.getByLabelText<HTMLInputElement>('Professor').value).toBe('Ana');
    expect(screen.getByLabelText<HTMLInputElement>('Professor').readOnly).toBe(true);
  });
  it('a estimativa sugerida acompanha o tipo até ser escolhida à mão', async () => {
    await open();
    expect(checked('4 h (sugerido)')).toBe(true);
    await pick('Prova');
    expect(checked('6 h (sugerido)')).toBe(true);
    expect(screen.getByLabelText('Hora da prova')).toBeTruthy();
    await pick('2 h');
    await pick('Seminário');
    expect(checked('2 h')).toBe(true);
  });
  it('outro valor aceita vírgula, em horas por padrão', async () => {
    const store = await open();
    fill('Título', 'Lista');
    fill('Data do prazo', inDays(5));
    await pick('Outro valor');
    expect(screen.getByLabelText<HTMLSelectElement>('Unidade').value).toBe('h');
    fill('Tempo', '1,5');
    await click('Salvar e planejar');
    expect(store.data.tasks[0]).toMatchObject({ title: 'Lista', estimatedMinutes: 90, priority: 2 });
  });
  it('outro valor em minutos', async () => {
    const store = await open();
    fill('Título', 'Lista');
    fill('Data do prazo', inDays(5));
    await pick('Outro valor');
    fill('Unidade', 'min');
    fill('Tempo', '50');
    await click('Salvar e planejar');
    expect(store.data.tasks[0]!.estimatedMinutes).toBe(60);
  });
  it('opções rápidas em minutos', async () => {
    const store = await open();
    expect(checked('15 min')).toBe(false);
    fill('Título', 'Lista');
    fill('Data do prazo', inDays(5));
    await pick('45 min');
    await click('Salvar e planejar');
    expect(store.data.tasks[0]!.estimatedMinutes).toBe(45);
  });
  it('15 min viram um bloco de 15 min', async () => {
    const store = await open();
    fill('Título', 'Leitura');
    fill('Data do prazo', inDays(5));
    await pick('15 min');
    await click('Salvar e planejar');
    const blocks = store.data.blocks.filter((b) => b.taskId === store.data.tasks[0]!.id);
    expect(blocks.map((b) => b.end - b.start)).toEqual([15]);
  });
  it('com erro, as mensagens ficam nos campos e nada é salvo', async () => {
    const store = await open();
    await click('Salvar e planejar');
    expect(screen.getByLabelText('Título').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Dê um título à atividade.')).toBeTruthy();
    expect(screen.getByText('Informe o prazo.')).toBeTruthy();
    expect(store.data.tasks).toEqual([]);
  });
  it('salvar mostra o resumo e quando estudar', async () => {
    const store = await open();
    fill('Título', 'Lista');
    fill('Data do prazo', inDays(10));
    await click('Salvar e planejar');
    expect(store.data.blocks.length).toBeGreaterThan(0);
    expect(text()).toContain('Seu planejamento comporta todas as atividades');
    expect(text()).toContain('Quando estudar');
    expect(screen.getAllByRole('listitem').some((li) => /\d\d\/\d\d · \d\d:\d\d–\d\d:\d\d/.test(li.textContent ?? ''))).toBe(true);
    expect(text()).toContain('porque "Lista"');
  });
  it.each([3, 60])('sem horário marcado (prazo em %i dias), orienta e não diz que cabe tudo', async (days) => {
    await open({ availabilityRules: [] });
    fill('Título', 'Lista');
    fill('Data do prazo', inDays(days));
    await click('Salvar e planejar');
    expect(text()).toContain('Você ainda não marcou horários para estudar.');
    expect(screen.getByRole('button', { name: 'Marcar horários' })).toBeTruthy();
    expect(text()).not.toContain('comporta todas');
    expect(text()).not.toMatch(/Falta lugar|ficam para depois/);
  });
  it('com falta de tempo, mostra o que falta e as saídas', async () => {
    await open();
    fill('Título', 'Projeto');
    fill('Data do prazo', inDays(2));
    await pick('Outro valor');
    fill('Tempo', '200');
    await click('Salvar e planejar');
    expect(text()).toMatch(/Falta lugar para .* de estudo de "Projeto"/);
    expect(text()).toContain('O que você pode fazer');
    expect(text()).not.toContain('comporta todas');
  });
});
