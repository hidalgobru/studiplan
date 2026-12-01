// O que o app precisa de uma pasta. A versão real usa o File System Access; a de memória serve aos testes.

export const DATA_FILE = 'studiplan.json';
export const BACKUP_DIR = 'backups';

/** Caminhos são relativos à pasta de dados, com "/" (ex.: "backups/x.json"). */
export interface Folder {
  readonly name: string;
  /** `null` quando o arquivo não existe. */
  read(path: string): Promise<string | null>;
  /** Cria a subpasta se preciso. O conteúdo só substitui o antigo quando a escrita termina. */
  write(path: string, content: string): Promise<void>;
  /** Nomes dos arquivos do diretório; vazio se ele não existe. */
  list(dir: string): Promise<string[]>;
  remove(path: string): Promise<void>;
  /** Como write e read, para arquivos que não são texto (materiais de estudo). */
  writeFile(path: string, content: Blob): Promise<void>;
  readFile(path: string): Promise<Blob | null>;
}

export class MemoryFolder implements Folder {
  readonly name = 'StudiPlan';
  files = new Map<string, string>();
  blobs = new Map<string, Blob>();
  /** Quando preenchido, toda operação falha com este erro. */
  failWith: Error | null = null;

  async read(path: string): Promise<string | null> {
    this.check();
    return this.files.get(path) ?? null;
  }

  async write(path: string, content: string): Promise<void> {
    this.check();
    this.files.set(path, content);
  }

  async list(dir: string): Promise<string[]> {
    this.check();
    return [...this.files.keys(), ...this.blobs.keys()].filter((p) => p.startsWith(`${dir}/`)).map((p) => p.slice(dir.length + 1));
  }

  async remove(path: string): Promise<void> {
    this.check();
    this.files.delete(path);
    this.blobs.delete(path);
  }

  async writeFile(path: string, content: Blob): Promise<void> {
    this.check();
    this.blobs.set(path, content);
  }

  async readFile(path: string): Promise<Blob | null> {
    this.check();
    return this.blobs.get(path) ?? null;
  }

  private check(): void {
    if (this.failWith) throw this.failWith;
  }
}
