// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { AppData } from '../src/data/schema';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { memoryStore } from './helpers';

afterEach(cleanup);

function opened(extra: Partial<AppData> = {}) {
  const store = memoryStore(extra);
  const state = { kind: 'ready' as const, store, folderName: 'StudiPlan' };
  const session = { state, subscribe: () => () => {} } as unknown as Session;
  render(<App session={session} />);
  return store;
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const heading = (name: string) => screen.queryByRole('heading', { level: 2, name });
const term = { id: 'p', name: '2026.2', startDate: '2026-08-03', endDate: '2026-12-18' };

async function addCourse() {
  await click('+ Nova matéria');
  fill('Nome da matéria', 'Cálculo');
  await click('Salvar matéria');
}

describe('boas-vindas', () => {
  it('percorrer salvando tudo chega à tela principal', async () => {
    const store = opened();
    expect(document.body.textContent).toContain('Passo 2 de 4');
    fill('Nome do período', '2026.2');
    fill('Início', '2026-08-03');
    fill('Fim', '2026-12-18');
    await click('Salvar e continuar');
    expect(document.body.textContent).toContain('Passo 3 de 4');
    await addCourse();
    await click('Continuar');
    expect(document.body.textContent).toContain('Passo 4 de 4');
    await click('segunda, 08:00 às 08:30');
    expect(store.data.onboardingCompletedAt).toBeNull();
    await click('Concluir');
    expect(screen.getByRole('navigation')).toBeTruthy();
    expect(store.data.periods).toHaveLength(1);
    expect(store.data.courses).toHaveLength(1);
    expect(store.data.availabilityRules).toHaveLength(1);
    expect(store.data.onboardingCompletedAt).not.toBeNull();
  });
  it('pular tudo também chega, sem dados', async () => {
    const store = opened();
    await click('Pular');
    await click('Pular');
    await click('Pular');
    expect(screen.getByRole('navigation')).toBeTruthy();
    expect(store.data.periods).toEqual([]);
    expect(store.data.courses).toEqual([]);
    expect(store.data.onboardingCompletedAt).not.toBeNull();
  });
  it('voltar mantém o que foi salvo', async () => {
    const store = opened({ periods: [term] });
    await addCourse();
    await click('Continuar');
    await click('Voltar');
    expect(heading('Suas matérias')).toBeTruthy();
    expect(screen.getByRole('listitem').textContent).toContain('Cálculo');
    await click('Voltar');
    expect(screen.getByLabelText<HTMLInputElement>('Nome do período').value).toBe('2026.2');
    await click('Salvar e continuar');
    expect(store.data.periods).toHaveLength(1);
  });
  it('reabrindo com período salvo, começa nas matérias', () => {
    opened({ periods: [term] });
    expect(heading('Suas matérias')).toBeTruthy();
  });
  it('com um formulário aberto não dá para avançar e perder o que foi digitado', async () => {
    opened({ periods: [term] });
    await click('+ Nova matéria');
    expect(screen.queryByRole('button', { name: 'Pular' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull();
    await click('Cancelar');
    await click('Pular');
    await click('+ Novo compromisso');
    expect(screen.queryByRole('button', { name: 'Pular' })).toBeNull();
  });
  it('quem já concluiu não vê', () => {
    opened({ onboardingCompletedAt: '2026-11-30T12:00:00.000Z' });
    expect(screen.getByRole('navigation')).toBeTruthy();
  });
});
