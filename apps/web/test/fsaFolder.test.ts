// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { FsaFolder } from '../src/storage/fsaFolder';

const notFound = () => new DOMException('não existe', 'NotFoundError');

/** Handle falso com o mínimo que o FsaFolder usa. `calls` registra a ordem das chamadas de escrita. */
function fakeDir(options: { fileError?: Error; writeError?: Error } = {}) {
  const calls: string[] = [];
  const dir = {
    name: 'StudiPlan',
    async getDirectoryHandle(): Promise<unknown> {
      throw notFound();
    },
    async getFileHandle(_name: string, o?: { create?: boolean }) {
      if (options.fileError) throw options.fileError;
      if (!o?.create) throw notFound();
      return {
        async createWritable() {
          calls.push('createWritable');
          return {
            async write() {
              calls.push('write');
              if (options.writeError) throw options.writeError;
            },
            async close() {
              calls.push('close');
            },
            async abort() {
              calls.push('abort');
            },
          };
        },
      };
    },
  };
  return { folder: new FsaFolder(dir as unknown as FileSystemDirectoryHandle), calls };
}

describe('FsaFolder', () => {
  it('arquivo inexistente é null e pasta inexistente é vazia', async () => {
    const { folder } = fakeDir();
    expect(await folder.read('studiplan.json')).toBeNull();
    expect(await folder.list('backups')).toEqual([]);
  });
  it('outros erros de leitura são propagados', async () => {
    const { folder } = fakeDir({ fileError: new DOMException('negado', 'NotAllowedError') });
    await expect(folder.read('studiplan.json')).rejects.toMatchObject({ name: 'NotAllowedError' });
  });
  it('só efetiva a escrita ao fechar', async () => {
    const { folder, calls } = fakeDir();
    await folder.write('studiplan.json', '{}');
    expect(calls).toEqual(['createWritable', 'write', 'close']);
  });
  it('arquivos binários também só são efetivados ao fechar', async () => {
    const { folder, calls } = fakeDir();
    await folder.writeFile('x.bin', new Blob(['abc']));
    expect(calls).toEqual(['createWritable', 'write', 'close']);
  });
  it('lista uma subpasta de subpasta', async () => {
    const leaf = {
      async *values() {
        yield { kind: 'file', name: 'a.pdf' };
      },
    };
    const root = { getDirectoryHandle: async () => ({ getDirectoryHandle: async () => leaf }) };
    expect(await new FsaFolder(root as unknown as FileSystemDirectoryHandle).list('materiais/Cálculo')).toEqual(['a.pdf']);
  });
  it('descarta a escrita que falhou', async () => {
    const { folder, calls } = fakeDir({ writeError: new Error('disco cheio') });
    await expect(folder.write('studiplan.json', '{}')).rejects.toThrow('disco cheio');
    expect(calls).toEqual(['createWritable', 'write', 'abort']);
  });
});
