// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { DataStore } from '../src/storage/dataStore';
import { setFree } from '../src/domain/availability';
import { AvailabilityGrid } from '../src/ui/AvailabilityGrid';
import { useData } from '../src/ui/useData';
import { memoryStore } from './helpers';

afterEach(cleanup);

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

function setup(extra: Parameters<typeof memoryStore>[0] = {}) {
  const store = memoryStore(extra);
  render(<Wired store={store} />);
  return store;
}

const cell = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const monday = (from: string, to: string) => cell(`segunda, ${from} às ${to}`);
const pressed = (el: HTMLElement) => el.getAttribute('aria-pressed');

describe('grade de disponibilidade', () => {
  it('clique pinta e clique de novo apaga', async () => {
    const store = setup();
    await userEvent.click(monday('08:00', '08:30'));
    expect(store.data.availabilityRules).toEqual([{ weekday: 1, start: 480, end: 510 }]);
    expect(pressed(monday('08:00', '08:30'))).toBe('true');
    await userEvent.click(monday('08:00', '08:30'));
    expect(store.data.availabilityRules).toEqual([]);
  });
  it('arrastar pinta o trecho; depois de soltar fora, passar o mouse não pinta', () => {
    const store = setup();
    fireEvent.pointerDown(monday('08:00', '08:30'));
    fireEvent.pointerEnter(monday('08:30', '09:00'), { buttons: 1 });
    fireEvent.pointerEnter(monday('09:00', '09:30'), { buttons: 1 });
    fireEvent.pointerUp(window);
    fireEvent.pointerEnter(monday('09:30', '10:00'), { buttons: 1 });
    expect(store.data.availabilityRules).toEqual([{ weekday: 1, start: 480, end: 570 }]);
  });
  it('horário ocupado fica desabilitado e arrastar por cima não o altera', () => {
    const store = setup({ commitments: [{ id: 'c', title: 'x', kind: 'other', weekdays: [1], start: 510, end: 540 }] });
    const busy = cell('segunda, 08:30 às 09:00, ocupado');
    expect(busy.disabled).toBe(true);
    fireEvent.pointerDown(monday('08:00', '08:30'));
    fireEvent.pointerEnter(busy, { buttons: 1 });
    fireEvent.pointerEnter(monday('09:00', '09:30'), { buttons: 1 });
    fireEvent.pointerUp(window);
    expect(store.data.availabilityRules).toEqual([
      { weekday: 1, start: 480, end: 510 },
      { weekday: 1, start: 540, end: 570 },
    ]);
  });
  it('pelo teclado: setas movem o foco e Espaço pinta', async () => {
    const store = setup();
    const first = monday('06:00', '06:30');
    expect(first.tabIndex).toBe(0);
    expect(monday('06:30', '07:00').tabIndex).toBe(-1);
    first.focus();
    await userEvent.keyboard('{ArrowDown}{ArrowRight}');
    expect(document.activeElement).toBe(cell('terça, 06:30 às 07:00'));
    await userEvent.keyboard(' ');
    expect(store.data.availabilityRules).toEqual([{ weekday: 2, start: 390, end: 420 }]);
  });
  it('explica que um clique basta', () => {
    setup();
    expect(document.body.textContent).toContain('Clique para marcar ou desmarcar; arraste para marcar vários de uma vez.');
  });
  it('mostra o total livre', async () => {
    setup({ availabilityRules: [{ weekday: 1, start: 480, end: 1320 }] });
    expect(document.body.textContent).toContain('14 h livres por semana');
    await userEvent.click(monday('08:00', '08:30'));
    expect(document.body.textContent).toContain('13 h 30 livres por semana');
  });
  it('a madrugada começa escondida e aparece pelo botão', async () => {
    setup();
    expect(screen.queryByRole('button', { name: 'segunda, 05:00 às 05:30' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar madrugada' }));
    expect(monday('05:00', '05:30')).toBeTruthy();
  });
  it('horário pintado antes das 06:00 mostra a madrugada sozinho', () => {
    setup({ availabilityRules: [{ weekday: 1, start: 300, end: 330 }] });
    expect(pressed(monday('05:00', '05:30'))).toBe('true');
  });
});
