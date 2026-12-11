// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyData, type AppData } from '../src/data/schema';
import { setFree } from '../src/domain/availability';
import type { Session } from '../src/session/session';
import type { DataStore } from '../src/storage/dataStore';
import { App } from '../src/ui/App';
import { AvailabilityGrid } from '../src/ui/AvailabilityGrid';
import { useData } from '../src/ui/useData';
import { memoryStore } from './helpers';

afterEach(cleanup);

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const tab = (name: string) => userEvent.click(screen.getByRole('tab', { name }));
const done = { onboardingCompletedAt: '2026-11-30T12:00:00.000Z' };
const appFor = (store: DataStore) => {
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  let chosen = 0;
  const session = { state, subscribe: () => () => {}, chooseFolder: async () => void chosen++ } as unknown as Session;
  return { element: <App session={session} />, chosen: () => chosen };
};
const leaveAsks = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('trocar de store (outra pasta ou recarga)', () => {
  it('as telas passam a mostrar os dados do novo store', async () => {
    const settings = (dailyCapMinutes: number): Partial<AppData> => ({ ...done, settings: { ...emptyData().settings, dailyCapMinutes } });
    const view = render(appFor(memoryStore(settings(360))).element);
    await click('Configurações');
    await tab('Planejamento');
    expect(field('Máximo de estudo por dia (horas)').value).toBe('6');
    view.rerender(appFor(memoryStore(settings(120))).element);
    expect(field('Máximo de estudo por dia (horas)').value).toBe('2');
    expect(screen.getByRole('heading', { level: 2, name: 'Configurações' })).toBeTruthy();
  });
});

describe('formulário não salvo', () => {
  it('mudar de seção pergunta antes de descartar', async () => {
    render(appFor(memoryStore(done)).element);
    await click('Matérias');
    await click('+ Nova matéria');
    fill('Nome da matéria', 'Cálculo');
    await click('Início');
    expect(field('Nome da matéria').value).toBe('Cálculo');
    await click('Continuar editando');
    expect(screen.queryByRole('button', { name: 'Descartar alterações' })).toBeNull();
    await click('Início');
    await click('Descartar alterações');
    expect(screen.getByRole('heading', { level: 2, name: 'Início' })).toBeTruthy();
  });
  it('vale para os ajustes de Configurações, e some depois de salvar', async () => {
    render(appFor(memoryStore(done)).element);
    await click('Configurações');
    await tab('Planejamento');
    fill('Máximo de estudo por dia (horas)', '6');
    expect(leaveAsks()).toBe(true);
    await click('Matérias');
    expect(screen.getByRole('button', { name: 'Descartar alterações' })).toBeTruthy();
    await click('Continuar editando');
    await click('Salvar ajustes');
    await click('Matérias');
    expect(screen.getByRole('heading', { level: 2, name: 'Matérias' })).toBeTruthy();
  });
  it('trocar de aba em Configurações também pergunta', async () => {
    render(appFor(memoryStore(done)).element);
    await click('Configurações');
    await tab('Planejamento');
    fill('Máximo de estudo por dia (horas)', '6');
    await tab('Período');
    await click('Continuar editando');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Período' }));
    expect(field('Máximo de estudo por dia (horas)').value).toBe('6');
    await tab('Período');
    await click('Descartar alterações');
    expect(field('Nome do período')).toBeTruthy();
  });
  it('trocar de aba com um compromisso sendo digitado pergunta', async () => {
    render(appFor(memoryStore(done)).element);
    await click('Configurações');
    await tab('Compromissos');
    await click('+ Novo compromisso');
    fill('Nome do compromisso', 'Estágio');
    await tab('Seus dados');
    await click('Continuar editando');
    expect(field('Nome do compromisso').value).toBe('Estágio');
    await tab('Seus dados');
    await click('Descartar alterações');
    expect(screen.getByRole('tab', { name: 'Seus dados', selected: true })).toBeTruthy();
  });
  it('trocar de aba com horários marcados e não salvos pergunta', async () => {
    render(appFor(memoryStore(done)).element);
    await click('Configurações');
    await tab('Horários para estudar');
    const cells = screen.getAllByRole('button').filter((b) => / 16:00 às 16:30$/.test(b.getAttribute('aria-label') ?? ''));
    fireEvent.click(cells.at(-1)!, { detail: 0 });
    expect(document.body.textContent).toContain('1 mudança não salva');
    await tab('Planejamento');
    await click('Continuar editando');
    expect(document.body.textContent).toContain('1 mudança não salva');
    await tab('Planejamento');
    await click('Descartar alterações');
    expect(screen.getByRole('tab', { name: 'Planejamento', selected: true })).toBeTruthy();
  });
  it('formulário aberto sem nada digitado não pergunta', async () => {
    render(appFor(memoryStore(done)).element);
    await click('Matérias');
    await click('+ Nova matéria');
    await click('Início');
    expect(screen.getByRole('heading', { level: 2, name: 'Início' })).toBeTruthy();
  });
  it('trocar de pasta também pergunta', async () => {
    const app = appFor(memoryStore(done));
    render(app.element);
    await click('Matérias');
    await click('+ Nova matéria');
    fill('Nome da matéria', 'x');
    await click('Trocar de pasta');
    expect(app.chosen()).toBe(0);
    await click('Descartar alterações');
    expect(app.chosen()).toBe(1);
  });
  it('com um compromisso aberto, os outros não podem ser editados nem removidos', async () => {
    const commitments = ['Estágio', 'Consulta'].map((title) => ({ id: title, title, kind: 'other' as const, weekdays: [1], start: 600, end: 660 }));
    render(appFor(memoryStore({ ...done, commitments })).element);
    await click('Configurações');
    await tab('Compromissos');
    await click('Editar Estágio');
    for (const name of ['Editar Consulta', 'Editar Estágio', 'Remover Estágio']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });
});

describe('grade', () => {
  function Wired({ store }: { store: DataStore }) {
    const data = useData(store);
    return (
      <AvailabilityGrid
        data={data}
        today="2026-11-30"
        onPaint={(weekday, window, free) =>
          store.update((d) => ({ ...d, availabilityRules: setFree(d.availabilityRules, weekday, window, free) }))
        }
      />
    );
  }
  it('com a primeira célula ocupada, o teclado ainda entra na grade', () => {
    const store = memoryStore({ commitments: [{ id: 'a', title: 'Academia', kind: 'other', weekdays: [1], start: 360, end: 420 }] });
    render(<Wired store={store} />);
    const reachable = screen
      .getAllByRole<HTMLButtonElement>('button')
      .filter((b) => b.classList.contains('cell') && b.tabIndex === 0);
    expect(reachable).toHaveLength(1);
    expect(reachable[0]!.disabled).toBe(false);
  });
  it('sem o botão do mouse pressionado, passar por cima não pinta', () => {
    const store = memoryStore();
    render(<Wired store={store} />);
    const cell = (name: string) => screen.getByRole('button', { name });
    fireEvent.pointerDown(cell('segunda, 08:00 às 08:30'));
    // o navegador não recebeu o pointerup (Alt+Tab, menu do sistema…)
    fireEvent.pointerEnter(cell('segunda, 08:30 às 09:00'), { buttons: 0 });
    fireEvent.pointerEnter(cell('segunda, 09:00 às 09:30'), { buttons: 1 });
    expect(store.data.availabilityRules).toEqual([{ weekday: 1, start: 480, end: 510 }]);
  });
});
