// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { CoursesPage } from '../src/ui/CoursesPage';
import { Shell } from '../src/ui/Shell';
import { memoryStore } from './helpers';

afterEach(cleanup);

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const slot = () => within(screen.getByRole('group', { name: 'Horário 1' }));

async function addCalculo() {
  await click('+ Nova matéria');
  fill('Nome da matéria', 'Cálculo');
  fill('Professor (opcional)', 'Ana');
  await click('Adicionar horário');
  await userEvent.click(slot().getByLabelText('Seg'));
  await userEvent.click(slot().getByLabelText('Qua'));
  fireEvent.change(slot().getByLabelText('Início'), { target: { value: '08:00' } });
  fireEvent.change(slot().getByLabelText('Fim'), { target: { value: '10:00' } });
  await click('Salvar matéria');
}

describe('matérias', () => {
  it('lista vazia explica o que fazer', () => {
    render(<CoursesPage store={memoryStore()} />);
    expect(document.body.textContent).toContain('Nenhuma matéria ainda');
  });
  it('cadastra com horário de aula e mostra na lista', async () => {
    const store = memoryStore();
    render(<CoursesPage store={store} />);
    await addCalculo();
    expect(store.data.courses[0]).toMatchObject({ name: 'Cálculo', professor: 'Ana' });
    expect(store.data.commitments[0]).toMatchObject({ kind: 'class', weekdays: [1, 3], start: 480, end: 600 });
    const item = screen.getByRole('listitem');
    expect(item.textContent).toContain('Cálculo');
    expect(item.textContent).toContain('Ana');
    expect(item.textContent).toContain('Seg, Qua 08:00–10:00');
  });
  it('com erro mostra as mensagens e não salva nada', async () => {
    const store = memoryStore();
    render(<CoursesPage store={store} />);
    await click('+ Nova matéria');
    await click('Adicionar horário');
    fireEvent.change(slot().getByLabelText('Início'), { target: { value: '10:00' } });
    fireEvent.change(slot().getByLabelText('Fim'), { target: { value: '09:00' } });
    await click('Salvar matéria');
    for (const message of ['Dê um nome à matéria.', 'Marque ao menos um dia.', 'O fim precisa ser depois do início.']) {
      expect(screen.getByText(message)).toBeTruthy();
    }
    const name = screen.getByLabelText('Nome da matéria');
    expect(document.getElementById(name.getAttribute('aria-describedby')!)!.textContent).toBe('Dê um nome à matéria.');
    expect(store.data.courses).toEqual([]);
  });
  it('remover um horário do formulário', async () => {
    render(<CoursesPage store={memoryStore()} />);
    await click('+ Nova matéria');
    await click('Adicionar horário');
    await click('Remover horário 1');
    expect(screen.queryByRole('group', { name: 'Horário 1' })).toBeNull();
  });
  it('cada horário tem um × que remove só ele', async () => {
    render(<CoursesPage store={memoryStore()} />);
    await click('+ Nova matéria');
    await click('Adicionar horário');
    await click('Adicionar horário');
    fireEvent.change(within(screen.getByRole('group', { name: 'Horário 2' })).getByLabelText('Início'), { target: { value: '21:00' } });
    const remove = screen.getByRole('button', { name: 'Remover horário 1' });
    expect(remove.textContent).toBe('×');
    expect(remove.getAttribute('type')).toBe('button');
    await userEvent.click(remove);
    expect(screen.queryByRole('group', { name: 'Horário 2' })).toBeNull();
    expect(slot().getByLabelText<HTMLInputElement>('Início').value).toBe('21:00');
  });
  it('editar vem preenchido, e cancelar não muda nada', async () => {
    const store = memoryStore();
    render(<CoursesPage store={store} />);
    await addCalculo();
    const before = store.data;
    await click('Editar Cálculo');
    expect(screen.getByLabelText<HTMLInputElement>('Nome da matéria').value).toBe('Cálculo');
    expect(slot().getByLabelText<HTMLInputElement>('Início').value).toBe('08:00');
    expect(slot().getByLabelText<HTMLInputElement>('Seg').checked).toBe(true);
    fill('Nome da matéria', 'Outra');
    await click('Cancelar');
    expect(store.data).toBe(before);
  });
  it('remover pede confirmação', async () => {
    const store = memoryStore();
    render(<CoursesPage store={store} />);
    await addCalculo();
    await click('Remover Cálculo');
    expect(store.data.courses).toHaveLength(1);
    await click('Cancelar');
    await click('Remover Cálculo');
    await click('Confirmar remoção');
    expect(store.data.courses).toEqual([]);
    expect(store.data.commitments).toEqual([]);
  });
  it('o menu abre a página', async () => {
    render(
      <Shell store={memoryStore()} folderName="x" onChooseFolder={() => {}} onReload={async () => true} onGrantPermission={async () => {}} />,
    );
    await click('Matérias');
    expect(screen.getByRole('button', { name: '+ Nova matéria' })).toBeTruthy();
    expect(screen.queryByText('Em construção.')).toBeNull();
  });
});
