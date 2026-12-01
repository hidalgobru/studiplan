// Os dados em uso pelo app e a gravação deles. Toda mudança passa por update(); a gravação é automática.
import { parseData, serializeData, type AppData } from '../data/schema';
import { backupsToDelete, stampName } from './backups';
import { BACKUP_DIR, DATA_FILE, type Folder } from './folder';

const BACKUP_INTERVAL_MS = 10 * 60_000;

export type SaveStatus =
  | { kind: 'saved'; backupFailed: boolean }
  | { kind: 'saving' } // inclui a espera antes de gravar
  | { kind: 'error'; reason: 'permission' | 'file-missing' | 'invalid' | 'unknown' }
  | { kind: 'conflict' };

type Failure = Extract<SaveStatus, { kind: 'error' | 'conflict' }>;

function failureOf(error: unknown): Failure {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return { kind: 'error', reason: 'permission' };
  if (name === 'NotFoundError') return { kind: 'error', reason: 'file-missing' };
  return { kind: 'error', reason: 'unknown' };
}

export class DataStore {
  private static count = 0;
  /** Muda a cada recarga, troca de pasta ou importação: serve de "key" para as telas recomeçarem. */
  id = ++DataStore.count;
  /** Cópia dos dados que estavam antes da última importação. */
  importBackup: string | null = null;
  /** A pasta de dados, também usada para os materiais. */
  readonly folder: Folder;
  private readonly now: () => Date;
  private readonly debounceMs: number;
  private current: AppData;
  /** Último texto que lemos ou escrevemos: se o arquivo for diferente disso, alguém mexeu nele. */
  private diskText: string | null;
  /** O que havia no arquivo ao abrir; é o conteúdo da primeira cópia. */
  private readonly openingText: string | null;
  private state: SaveStatus = { kind: 'saved', backupFailed: false };
  private listeners = new Set<() => void>();
  private version = 0; // aumenta a cada mudança
  private savedVersion = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private lastBackupAt: number | null = null;
  private backupFailed = false;
  private conflictPath: string | null = null;

  constructor(o: { folder: Folder; data: AppData; diskText: string | null; now?: () => Date; debounceMs?: number }) {
    this.folder = o.folder;
    this.current = o.data;
    this.diskText = o.diskText;
    this.openingText = o.diskText;
    this.now = o.now ?? (() => new Date());
    this.debounceMs = o.debounceMs ?? 500;
  }

  get data(): AppData {
    return this.current;
  }

  get status(): SaveStatus {
    return this.state;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  update(change: (data: AppData) => AppData): void {
    this.current = change(this.current);
    this.version++;
    if (this.state.kind !== 'conflict') this.state = { kind: 'saving' };
    this.emit();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.debounceMs);
  }

  /** Grava já o que estiver pendente. Nunca rejeita: o resultado fica em `status`. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    // Uma gravação por vez.
    while (this.running) await this.running;
    if (this.version === this.savedVersion) return;
    this.running = this.write();
    try {
      await this.running;
    } finally {
      this.running = null;
    }
  }

  /** Troca todos os dados (importação), só depois de guardar os atuais em backups/. */
  async replace(data: AppData): Promise<boolean> {
    // Em conflito nada é gravado; a troca ficaria só na tela.
    if (this.state.kind === 'conflict') return false;
    const path = stampName('importacao', this.now());
    try {
      await this.folder.write(path, serializeData(this.current));
    } catch {
      return false;
    }
    this.importBackup = path;
    this.id = ++DataStore.count;
    this.update(() => data);
    await this.flush();
    return true;
  }

  /** Guarda a versão que está na tela em backups/conflito-*.json (uma por episódio de conflito). */
  async keepCopy(): Promise<boolean> {
    try {
      this.conflictPath ??= stampName('conflito', this.now());
      await this.folder.write(this.conflictPath, serializeData(this.current));
      return true;
    } catch {
      return false;
    }
  }

  private async write(): Promise<void> {
    // Repete enquanto surgirem mudanças durante a própria escrita.
    while (this.version !== this.savedVersion) {
      const version = this.version;
      const failure = await this.writeOnce(serializeData(this.current));
      if (failure) {
        this.state = failure;
        this.emit();
        return;
      }
      this.savedVersion = version;
    }
    this.state = { kind: 'saved', backupFailed: this.backupFailed };
    this.emit();
  }

  private async writeOnce(text: string): Promise<Failure | null> {
    try {
      if (parseData(text).kind !== 'ok') return { kind: 'error', reason: 'invalid' };
      const onDisk = await this.folder.read(DATA_FILE);
      if (onDisk === null && this.diskText !== null) return { kind: 'error', reason: 'file-missing' };
      if (onDisk !== this.diskText) {
        await this.keepCopy();
        return { kind: 'conflict' };
      }
      await this.backup(text);
      await this.folder.write(DATA_FILE, text);
      this.diskText = text;
      return null;
    } catch (error) {
      return failureOf(error);
    }
  }

  /** Falhar aqui não impede a gravação principal, mas fica registrado para a tela avisar. */
  private async backup(newText: string): Promise<void> {
    const now = this.now();
    const first = this.lastBackupAt === null;
    if (!first && now.getTime() - this.lastBackupAt! < BACKUP_INTERVAL_MS) return;
    // Na primeira vez guardamos o que encontramos ao abrir; depois, o conteúdo novo.
    const content = first ? (this.openingText ?? this.diskText) : newText;
    if (content === null) return;
    try {
      await this.folder.write(stampName('studiplan', now), content);
    } catch {
      this.backupFailed = true;
      return;
    }
    this.lastBackupAt = now.getTime();
    this.backupFailed = false;
    await this.removeOldBackups(now);
  }

  /** A cópia já foi feita: um arquivo antigo preso só fica para a próxima limpeza. */
  private async removeOldBackups(now: Date): Promise<void> {
    try {
      for (const name of backupsToDelete(await this.folder.list(BACKUP_DIR), now)) {
        await this.folder.remove(`${BACKUP_DIR}/${name}`);
      }
    } catch {
      // tenta de novo na próxima cópia
    }
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}
