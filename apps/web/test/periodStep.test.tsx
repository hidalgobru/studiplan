// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyData, serializeData, type AppData } from '../src/data/schema';
import type { Session } from '../src/session/session';
import { DataStore } from '../src/storage/dataStore';
import { DATA_FILE, MemoryFolder } from '../src/storage/folder';
import { App } from '../src/ui/App';

afterEach(cleanup);
const chooseFolder = vi.fn(async () => {});

function opened(data: AppData = emptyData()) {
  const folder = new MemoryFolder();
  folder.files.set(DATA_FILE, serializeData(data));
  const store = new DataStore({ folder, data, diskText: serializeData(data), debounceMs: 60_000 });
  const state = { kind: 'ready' as const, store, folderName: 'StudiPlan' };
  const session = { state, subscribe: () => () => {}, chooseFolder } as unknown as Session;
  render(<App session={session} />);
  return store;
}

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('boas-vindas: período', () => {
  it('salvar guarda o período e segue para as matérias', async () => {
    const store = opened();
    fill('Nome do período', '  2026.2 ');
    fill('Início', '2026-08-03');
    fill('Fim', '2026-12-18');
    await click('Salvar e continuar');
    expect(store.data.periods).toEqual([
      { id: expect.any(String), name: '2026.2', startDate: '2026-08-03', endDate: '2026-12-18' },
    ]);
    expect(store.data.onboardingCompletedAt).toBeNull();
    expect(screen.getByRole('heading', { name: 'Suas matérias' })).toBeTruthy();
  });
  it('com erro nada é salvo e a mensagem fica ligada ao campo', async () => {
    const store = opened();
    fill('Início', '2026-08-03');
    fill('Fim', '2026-08-01');
    await click('Salvar e continuar');
    expect(store.data.periods).toEqual([]);
    expect(store.data.onboardingCompletedAt).toBeNull();
    for (const [label, message] of [
      ['Nome do período', 'Dê um nome ao período.'],
      ['Fim', 'O fim precisa ser depois do início.'],
    ] as const) {
      const input = screen.getByLabelText(label);
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(document.getElementById(input.getAttribute('aria-describedby')!)!.textContent).toBe(message);
    }
    expect(screen.getByLabelText('Início').getAttribute('aria-describedby')).toBeNull();
  });
  it('pular não cria período', async () => {
    const store = opened();
    await click('Pular');
    expect(store.data.periods).toEqual([]);
    expect(store.data.onboardingCompletedAt).toBeNull();
    expect(screen.getByRole('heading', { name: 'Suas matérias' })).toBeTruthy();
  });
  it('mostra a pasta e deixa trocar, caso tenha sido a errada', async () => {
    opened();
    expect(screen.getByRole('main').textContent).toContain('Pasta: StudiPlan');
    await click('Escolher outra pasta');
    expect(chooseFolder).toHaveBeenCalled();
  });
  it('quem já concluiu não vê o passo', () => {
    opened({ ...emptyData(), onboardingCompletedAt: '2026-11-30T12:00:00.000Z' });
    expect(screen.queryByLabelText('Nome do período')).toBeNull();
    expect(screen.getByRole('navigation')).toBeTruthy();
  });
});
