// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyData } from '../src/data/schema';
import { todayOf } from '../src/domain/clock';
import { addDays, startOfWeek } from '../src/domain/dates';
import { saveCourse } from '../src/domain/courses';
import { SettingsPage } from '../src/ui/SettingsPage';
import { Shell } from '../src/ui/Shell';
import { memoryStore } from './helpers';

afterEach(cleanup);

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const tab = (name: string) => userEvent.click(screen.getByRole('tab', { name }));

function setup(extra: Parameters<typeof memoryStore>[0] = {}) {
  const store = memoryStore(extra);
  render(<SettingsPage store={store} />);
  return store;
}

describe('data de hoje', () => {
  it('usa o relógio local', () => {
    expect(todayOf(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('configurações', () => {
  it('uma aba por vez, começando em Período', async () => {
    setup();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Período',
      'Compromissos',
      'Horários para estudar',
      'Planejamento',
      'Seus dados',
    ]);
    expect(screen.getByRole('tab', { name: 'Período' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel', { name: 'Período' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Salvar ajustes' })).toBeNull();
    await tab('Planejamento');
    expect(screen.getByRole('button', { name: 'Salvar ajustes' })).toBeTruthy();
    expect(screen.queryByLabelText('Nome do período')).toBeNull();
  });
  it('cada aba só aponta para um painel que existe', async () => {
    setup();
    for (const t of screen.getAllByRole('tab')) {
      const target = t.getAttribute('aria-controls');
      if (t.getAttribute('aria-selected') === 'true') expect(document.getElementById(target!)).toBe(screen.getByRole('tabpanel'));
      else expect(target).toBeNull();
    }
  });
  it('Home e End levam à primeira e à última aba', async () => {
    setup();
    screen.getByRole('tab', { name: 'Período' }).focus();
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Seus dados', selected: true }));
    await userEvent.keyboard('{Home}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Período', selected: true }));
  });
  it('setas trocam de aba, em círculo', async () => {
    setup();
    screen.getByRole('tab', { name: 'Período' }).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Seus dados', selected: true }));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Período', selected: true }));
  });
  it('salvar o período leva as aulas junto', async () => {
    const store = setup();
    store.update((d) =>
      saveCourse(d, { name: 'Cálculo', professor: '', color: '#5b3cc4', classes: [{ weekdays: [1], start: 480, end: 600 }] }, null, () =>
        crypto.randomUUID(),
      ),
    );
    fill('Nome do período', '2026.2');
    fill('Início', '2026-08-03');
    fill('Fim', '2026-12-18');
    await click('Salvar período');
    expect(store.data.periods[0]).toMatchObject({ name: '2026.2' });
    expect(store.data.commitments[0]).toMatchObject({ from: '2026-08-03', until: '2026-12-18' });
    expect(field('Nome do período').value).toBe('2026.2');
  });
  it('compromisso semanal e pontual aparecem descritos; editar e remover', async () => {
    const store = setup();
    await tab('Compromissos');
    await click('+ Novo compromisso');
    fill('Nome do compromisso', 'Estágio');
    await userEvent.click(screen.getByLabelText('Seg'));
    fill('Começa às', '18:00');
    fill('Termina às', '22:00');
    await click('Salvar compromisso');
    expect(document.body.textContent).toContain('Seg · 18:00–22:00');

    await click('+ Novo compromisso');
    fill('Nome do compromisso', 'Consulta');
    await userEvent.click(screen.getByLabelText('Só uma vez'));
    fill('Data', '2030-12-15');
    fill('Começa às', '14:00');
    fill('Termina às', '15:00');
    await click('Salvar compromisso');
    expect(document.body.textContent).toContain('15/12/2030 · 14:00–15:00');

    await click('Editar Estágio');
    expect(field('Nome do compromisso').value).toBe('Estágio');
    expect(field('Começa às').value).toBe('18:00');
    await click('Cancelar');

    await click('Remover Consulta');
    expect(store.data.commitments).toHaveLength(2);
    await click('Confirmar remoção');
    expect(store.data.commitments.map((c) => c.title)).toEqual(['Estágio']);
  });
  it('compromisso com erro não é salvo', async () => {
    const store = setup();
    await tab('Compromissos');
    await click('+ Novo compromisso');
    await click('Salvar compromisso');
    expect(screen.getByText('Dê um nome ao compromisso.')).toBeTruthy();
    expect(screen.getByText('Marque ao menos um dia.')).toBeTruthy();
    expect(store.data.commitments).toEqual([]);
  });
  it('pintar na grade grava a disponibilidade ao salvar para todas as semanas', async () => {
    const store = setup();
    await tab('Horários para estudar');
    const monday = screen.getAllByRole('button').find((b) => /^segunda, \d\d\/\d\d, 08:00 às 08:30$/.test(b.getAttribute('aria-label') ?? ''))!;
    await userEvent.click(monday);
    expect(store.data.availabilityRules).toEqual([]);
    await click('Salvar para todas as semanas');
    expect(store.data.availabilityRules).toEqual([{ weekday: 1, start: 480, end: 510 }]);
  });
  it('ajustes do planejamento são convertidos', async () => {
    const store = setup();
    await tab('Planejamento');
    expect(field('Máximo de estudo por dia (horas)').value).toBe('4');
    fill('Máximo de estudo por dia (horas)', '5');
    fill('Folga de segurança do dia (%)', '20');
    fill('Quantos dias à frente planejar', '21');
    fill('Terminar trabalhos antes do prazo (horas)', '48');
    await click('Salvar ajustes');
    expect(store.data.settings).toEqual({ dailyCapMinutes: 300, bufferRatio: 0.2, horizonDays: 21, marginMinutes: 2880, weekStart: 1 });
  });
  it.each([
    ['Máximo de estudo por dia (horas)', '20', 'Use um valor entre 0,5 e 16.'],
    ['Folga de segurança do dia (%)', '95', 'Use um número inteiro entre 0 e 90.'],
    ['Quantos dias à frente planejar', '', 'Use um número inteiro entre 1 e 60.'],
    ['Terminar trabalhos antes do prazo (horas)', '-1', 'Use um valor entre 0 e 168.'],
  ])('%s fora da faixa não salva', async (label, value, message) => {
    const store = setup();
    await tab('Planejamento');
    const before = store.data;
    fill(label, value);
    await click('Salvar ajustes');
    expect(screen.getByText(message)).toBeTruthy();
    expect(store.data).toBe(before);
  });
  it('começo da semana é salvo com os ajustes e muda a ordem dos dias', async () => {
    const store = setup();
    await tab('Planejamento');
    const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });
    expect(screen.getByRole('group', { name: 'A semana começa no' })).toBeTruthy();
    expect(radio('Segunda').checked).toBe(true);
    await userEvent.click(radio('Domingo'));
    await click('Salvar ajustes');
    expect(store.data.settings.weekStart).toBe(0);
    await tab('Compromissos');
    await click('+ Novo compromisso');
    const days = screen.getByRole('group', { name: 'Dias' });
    expect([...days.querySelectorAll('label')].map((l) => l.textContent)).toEqual(['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']);
  });
  it('trocar o começo da semana leva a grade para a semana de hoje', async () => {
    setup({ settings: { ...emptyData().settings, weekStart: 0 } });
    const today = todayOf(new Date());
    const first = startOfWeek(today, 1);
    const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
    await tab('Planejamento');
    await userEvent.click(screen.getByRole('radio', { name: 'Segunda' }));
    await click('Salvar ajustes');
    await tab('Horários para estudar');
    expect(screen.getByRole('heading', { level: 4, name: `${dm(first)} – ${dm(addDays(first, 6))}` })).toBeTruthy();
    expect(document.body.textContent).not.toContain('Semanas passadas são só para consulta');
  });
  it('o menu abre a página', async () => {
    render(
      <Shell store={memoryStore()} folderName="x" onChooseFolder={() => {}} onReload={async () => true} onGrantPermission={async () => {}} />,
    );
    await click('Configurações');
    await tab('Planejamento');
    expect(screen.getByRole('button', { name: 'Salvar ajustes' })).toBeTruthy();
  });
});
