// Folder sobre a pasta que a pessoa escolheu (File System Access API, Chrome e Edge).
import type { Folder } from './folder';

const isNotFound = (error: unknown): boolean => (error as { name?: string } | null)?.name === 'NotFoundError';

export class FsaFolder implements Folder {
  constructor(private readonly root: FileSystemDirectoryHandle) {}

  get name(): string {
    return this.root.name;
  }

  async read(path: string): Promise<string | null> {
    const file = await this.readFile(path);
    return file === null ? null : await file.text();
  }

  async readFile(path: string): Promise<Blob | null> {
    try {
      const { dir, file } = await this.locate(path, false);
      const handle = await dir.getFileHandle(file);
      return await handle.getFile();
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  write(path: string, content: string): Promise<void> {
    return this.save(path, content);
  }

  writeFile(path: string, content: Blob): Promise<void> {
    return this.save(path, content);
  }

  private async save(path: string, content: string | Blob): Promise<void> {
    const { dir, file } = await this.locate(path, true);
    const handle = await dir.getFileHandle(file, { create: true });
    // O navegador grava num arquivo temporário e só troca pelo definitivo no close().
    const writable = await handle.createWritable();
    try {
      await writable.write(content);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => {});
      throw error;
    }
  }

  async list(dir: string): Promise<string[]> {
    try {
      let handle = this.root;
      for (const part of dir.split('/')) handle = await handle.getDirectoryHandle(part);
      const names: string[] = [];
      for await (const entry of handle.values()) if (entry.kind === 'file') names.push(entry.name);
      return names;
    } catch (error) {
      if (isNotFound(error)) return [];
      throw error;
    }
  }

  async remove(path: string): Promise<void> {
    const { dir, file } = await this.locate(path, false);
    await dir.removeEntry(file);
  }

  /** Separa "a/b.json" no diretório "a" e no nome "b.json". */
  private async locate(path: string, create: boolean) {
    const parts = path.split('/');
    const file = parts.pop()!;
    let dir = this.root;
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create });
    return { dir, file };
  }
}
