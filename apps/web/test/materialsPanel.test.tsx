// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Material } from '../src/data/schema';
import { LARGE_FILE } from '../src/domain/materials';
import { MemoryFolder } from '../src/storage/folder';
import { CoursesPage } from '../src/ui/CoursesPage';
import { memoryStore } from './helpers';

let opened: { type: string }[] = [];
let downloads: string[] = [];

beforeEach(() => {
  opened = [];
  downloads = [];
  const blobs = new Map<string, Blob>();
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    const url = `blob:${blobs.size}`;
    blobs.set(url, blob as Blob);
    return url;
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(window, 'open').mockImplementation((url) => {
    opened.push({ type: blobs.get(String(url))!.type });
    return {} as Window;
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const text = () => document.body.textContent ?? '';
const attach = (...files: File[]) => userEvent.upload(screen.getByLabelText('Anexar arquivo'), files, { applyAccept: false });

async function open(materials: Material[] = []) {
  const course = { id: 'c', periodId: null, name: 'Cálculo', color: '#5b3cc4', professor: '', materials, archivedAt: null };
  const store = memoryStore({ courses: [course] });
  const folder = store.folder as MemoryFolder;
  for (const m of materials) if (m.kind === 'file') folder.blobs.set(m.path, new Blob(['x']));
  render(<CoursesPage store={store} />);
  await click(`Materiais de Cálculo (${materials.length})`);
  return { store, folder, saved: () => store.data.courses[0]!.materials };
}
const stored = (name: string): Material => ({ kind: 'file', id: name, name, path: `materiais/Cálculo/${name}` });

describe('materiais da matéria', () => {
  it('anexar copia os arquivos e os lista', async () => {
    const { folder, saved } = await open();
    await attach(new File(['um'], 'a.pdf'), new File(['dois'], 'b.docx'));
    await waitFor(() => expect(saved()).toHaveLength(2));
    expect([...folder.blobs.keys()]).toEqual(['materiais/Cálculo/a.pdf', 'materiais/Cálculo/b.docx']);
    expect(screen.getByRole('button', { name: 'Abrir a.pdf' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Baixar b.docx' })).toBeTruthy();
    await click('Voltar às matérias');
    expect(screen.getByRole('button', { name: 'Materiais de Cálculo (2)' })).toBeTruthy();
  });
  it('arquivo grande só é copiado depois de confirmar', async () => {
    const { folder, saved } = await open();
    const big = new File(['x'], 'aula.mp4');
    Object.defineProperty(big, 'size', { value: LARGE_FILE + 1 });
    await attach(big);
    expect(text()).toContain('"aula.mp4" tem 100 MB');
    expect(folder.blobs.size).toBe(0);
    await click('Não copiar');
    expect(saved()).toEqual([]);
    await attach(big);
    await click('Copiar mesmo assim');
    await waitFor(() => expect(saved()).toHaveLength(1));
  });
  it('falha na cópia avisa e não registra', async () => {
    const { folder, saved } = await open();
    folder.failWith = new Error('disco cheio');
    await attach(new File(['um'], 'a.pdf'));
    expect(await screen.findByText('Não consegui copiar "a.pdf". Confira se a pasta está acessível.')).toBeTruthy();
    expect(saved()).toEqual([]);
  });
  it('PDF abre no navegador; HTML é só baixado', async () => {
    await open([stored('a.pdf'), stored('pagina.html')]);
    await click('Abrir a.pdf');
    expect(opened).toEqual([{ type: 'application/pdf' }]);
    expect(screen.queryByRole('button', { name: 'Abrir pagina.html' })).toBeNull();
    await click('Baixar pagina.html');
    expect(downloads).toEqual(['pagina.html']);
    expect(opened).toHaveLength(1);
  });
  it('arquivo que sumiu da pasta é avisado', async () => {
    const { folder } = await open([stored('a.pdf')]);
    folder.blobs.clear();
    await click('Abrir a.pdf');
    expect(await screen.findByText('Não encontrei este arquivo na pasta.')).toBeTruthy();
  });
  it('link é validado, abre em outra aba e um endereço perigoso nunca vira link', async () => {
    const { saved } = await open([{ kind: 'link', id: 'x', title: 'Estranho', url: 'javascript:alert(1)' }]);
    expect(screen.queryByRole('link', { name: 'Estranho' })).toBeNull();
    fill('Nome do link', 'Site');
    fill('Endereço', 'javascript:alert(1)');
    await click('Adicionar link');
    expect(screen.getByText('Use um endereço que comece com http:// ou https://.')).toBeTruthy();
    expect(saved()).toHaveLength(1);
    fill('Endereço', ' https://exemplo.org ');
    await click('Adicionar link');
    expect(saved()[1]).toMatchObject({ kind: 'link', title: 'Site', url: 'https://exemplo.org' });
    const link = screen.getByRole('link', { name: 'Site' });
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(screen.getByLabelText<HTMLInputElement>('Nome do link').value).toBe('');
  });
  it('remover apaga o registro e a cópia, depois de confirmar', async () => {
    const { folder, saved } = await open([stored('a.pdf')]);
    await click('Remover a.pdf');
    expect(text()).toContain('Remover também apaga a cópia na pasta.');
    expect(folder.blobs.size).toBe(1);
    await act(() => click('Confirmar remoção'));
    await waitFor(() => expect(folder.blobs.size).toBe(0));
    expect(saved()).toEqual([]);
  });
  it('não apaga a cópia que outro registro ainda usa, nem se os dados não forem gravados', async () => {
    const first = await open([stored('a.pdf'), { ...stored('a.pdf'), id: 'outro' }]);
    await userEvent.click(screen.getAllByRole('button', { name: 'Remover a.pdf' })[0]!);
    await act(() => click('Confirmar remoção'));
    expect(first.saved()).toHaveLength(1);
    expect(first.folder.blobs.size).toBe(1);
    cleanup();

    const second = await open([stored('a.pdf')]);
    second.folder.files.set('studiplan.json', 'alterado por fora');
    await click('Remover a.pdf');
    await act(() => click('Confirmar remoção'));
    expect(second.folder.blobs.size).toBe(1);
  });
});
