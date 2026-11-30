// Máquina de estados da abertura: do "qual é a pasta?" até os dados carregados.
// Não conhece o navegador: tudo que é do navegador chega por SessionEnv.
import { emptyData, serializeData, type AppData } from '../data/schema';
import { DataStore } from '../storage/dataStore';
import { DATA_FILE, type Folder } from '../storage/folder';
import { keepBrokenFile, loadData, restoreBackup } from '../storage/repository';

export interface PickedFolder {
  folder: Folder;
  hasPermission(): Promise<boolean>;
  /** Precisa ser chamado a partir de um clique. */
  requestPermission(): Promise<boolean>;
}

export interface SessionEnv {
  supported: boolean;
  acquireTabLock(): Promise<boolean>;
  /** `null` quando a pessoa cancela. */
  pickFolder(): Promise<PickedFolder | null>;
  remembered: { load(): Promise<PickedFolder | null>; save(p: PickedFolder): Promise<void> };
  now(): Date;
}

export type SessionState =
  | { kind: 'loading' }
  | { kind: 'unsupported' }
  | { kind: 'other-tab' }
  | { kind: 'choose-folder' }
  | { kind: 'reauthorize'; folderName: string }
  | { kind: 'recover'; reason: 'corrupt' | 'missing'; folderName: string; backup: string | null }
  | { kind: 'newer-version' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; store: DataStore; folderName: string };

const READ_ERROR = 'Não foi possível ler a pasta de dados. Confira se ela ainda existe e tente de novo.';

export class Session {
  private current: SessionState = { kind: 'loading' };
  private listeners = new Set<() => void>();
  /** Pasta em uso (ou prestes a ser). */
  private picked: PickedFolder | null = null;
  private locked = false;
  private busy = false;

  constructor(private readonly env: SessionEnv) {}

  get state(): SessionState {
    return this.current;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  async start(): Promise<void> {
    if (!this.env.supported) return this.set({ kind: 'unsupported' });
    await this.run(async () => {
      this.locked ||= await this.env.acquireTabLock();
      if (!this.locked) return this.set({ kind: 'other-tab' });
      const remembered = await this.env.remembered.load().catch(() => null);
      if (!remembered) return this.set({ kind: 'choose-folder' });
      this.picked = remembered;
      if (!(await remembered.hasPermission())) {
        return this.set({ kind: 'reauthorize', folderName: remembered.folder.name });
      }
      await this.open(remembered, false);
    });
  }

  /** Escolhe (ou troca) a pasta. Com o app aberto, só troca depois de guardar o que está pendente. */
  async chooseFolder(): Promise<void> {
    await this.run(async () => {
      const state = this.current;
      // O seletor precisa ser a primeira chamada depois do clique. Se ele falhar com o app aberto, nada muda.
      const picking = this.env.pickFolder();
      const picked = await (state.kind === 'ready' ? picking.catch(() => null) : picking);
      if (!picked) return;
      if (state.kind === 'ready' && !(await this.secure(state.store))) return;
      this.picked = picked;
      await this.open(picked, true);
    });
  }

  async reauthorize(): Promise<void> {
    const picked = this.picked;
    if (!picked) return;
    await this.run(async () => {
      if (await picked.requestPermission()) await this.open(picked, false);
    });
  }

  async restore(): Promise<void> {
    const state = this.current;
    const picked = this.picked;
    if (state.kind !== 'recover' || !state.backup || !picked) return;
    const backup = state.backup;
    await this.run(async () => {
      const { data, text } = await restoreBackup(picked.folder, backup, this.env.now());
      await this.ready(picked, data, text);
    });
  }

  async startFresh(): Promise<void> {
    const picked = this.picked;
    if (this.current.kind !== 'recover' || !picked) return;
    await this.run(async () => {
      await keepBrokenFile(picked.folder, this.env.now());
      await this.create(picked);
    });
  }

  /**
   * Relê o arquivo. Antes, grava o que der; o que não puder ser gravado vai para uma cópia.
   * Devolve false (e não recarrega) se nem a cópia puder ser feita, para não perder a mudança.
   */
  async reload(): Promise<boolean> {
    const state = this.current;
    const picked = this.picked;
    if (state.kind !== 'ready' || !picked) return false;
    if (!(await this.secure(state.store))) return false;
    await this.run(() => this.open(picked, false));
    return true;
  }

  /** Pede a permissão outra vez (o navegador pode revogá-la) e grava o que estava pendente. */
  async grantPermission(): Promise<void> {
    const state = this.current;
    if (state.kind !== 'ready' || !this.picked) return;
    if (await this.picked.requestPermission()) await state.store.flush();
  }

  /** Grava o pendente ou, se não der, guarda uma cópia. False: sair desta tela perderia a mudança. */
  private async secure(store: DataStore): Promise<boolean> {
    await store.flush();
    return store.status.kind === 'saved' || (await store.keepCopy());
  }

  private async open(picked: PickedFolder, justChosen: boolean): Promise<void> {
    const result = await loadData(picked.folder);
    const folderName = picked.folder.name;
    switch (result.kind) {
      case 'ok':
        return this.ready(picked, result.data, result.text);
      case 'empty':
        // Só uma pasta recém-escolhida começa do zero. Se a de sempre ficou vazia, os dados sumiram.
        if (justChosen) return this.create(picked);
        return this.set({ kind: 'recover', reason: 'missing', folderName, backup: null });
      case 'missing':
        return this.set({ kind: 'recover', reason: 'missing', folderName, backup: result.backup });
      case 'corrupt':
        return this.set({ kind: 'recover', reason: 'corrupt', folderName, backup: result.backup });
      case 'newer':
        return this.set({ kind: 'newer-version' });
    }
  }

  private async create(picked: PickedFolder): Promise<void> {
    const data = emptyData();
    const text = serializeData(data);
    await picked.folder.write(DATA_FILE, text);
    await this.ready(picked, data, text);
  }

  private async ready(picked: PickedFolder, data: AppData, diskText: string): Promise<void> {
    // Não conseguir lembrar a pasta só custa escolhê-la de novo na próxima vez.
    await this.env.remembered.save(picked).catch(() => {});
    const store = new DataStore({ folder: picked.folder, data, diskText, now: this.env.now });
    this.set({ kind: 'ready', store, folderName: picked.folder.name });
  }

  /** Uma ação por vez (clique duplo) e nenhum erro cru na tela. */
  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await action();
    } catch {
      this.set({ kind: 'error', message: READ_ERROR });
    } finally {
      this.busy = false;
    }
  }

  private set(state: SessionState): void {
    this.current = state;
    for (const listener of this.listeners) listener();
  }
}
