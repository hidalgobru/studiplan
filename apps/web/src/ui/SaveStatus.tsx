// Mostra se os dados estão gravados e, quando não estão, o que fazer.
import { useState, useSyncExternalStore } from 'react';
import type { DataStore, SaveStatus as Status } from '../storage/dataStore';
import { downloadData } from './download';

export interface SaveActions {
  /** Devolve false quando não deu para recarregar sem perder a mudança. */
  onReload(): Promise<boolean>;
  onGrantPermission(): Promise<void>;
}

type Action = 'retry' | 'grant' | 'reload';

function describe(status: Status): { text: string; action?: Action } {
  if (status.kind === 'saved') {
    return { text: status.backupFailed ? 'Salvo, mas não consegui fazer a cópia de segurança.' : 'Salvo' };
  }
  if (status.kind === 'saving') return { text: 'Salvando…' };
  if (status.kind === 'conflict') {
    return {
      text: 'O arquivo foi alterado fora desta tela e não foi sobrescrito. Ao recarregar, a versão desta tela fica guardada em backups.',
      action: 'reload',
    };
  }
  switch (status.reason) {
    case 'permission':
      return { text: 'O navegador retirou o acesso à pasta. Suas mudanças ainda estão nesta tela.', action: 'grant' };
    case 'file-missing':
      return {
        text: 'O arquivo de dados não está mais na pasta. Ao recarregar, a versão desta tela fica guardada em backups e pode ser restaurada.',
        action: 'reload',
      };
    case 'invalid':
      return { text: 'Há um dado inválido e nada foi gravado. Recarregue para voltar ao que estava salvo.', action: 'reload' };
    default:
      return { text: 'Não foi possível salvar. Suas mudanças ainda estão nesta tela.', action: 'retry' };
  }
}

const LABELS: Record<Action, string> = { retry: 'Tentar de novo', grant: 'Permitir acesso', reload: 'Recarregar do arquivo' };

export function SaveStatus({ store, onReload, onGrantPermission }: { store: DataStore } & SaveActions) {
  const status = useSyncExternalStore(store.subscribe, () => store.status);
  const [reloadFailed, setReloadFailed] = useState(false);
  const { text, action } = describe(status);

  async function run(chosen: Action) {
    if (chosen === 'retry') await store.flush();
    else if (chosen === 'grant') await onGrantPermission();
    else setReloadFailed(!(await onReload()));
  }

  return (
    <div role="status" aria-live="polite" className={action ? 'save-status problem' : 'save-status'}>
      <span>{text}</span>
      {action && (
        <button type="button" className="button secondary" onClick={() => void run(action)}>
          {LABELS[action]}
        </button>
      )}
      {/* Se a pasta estiver inacessível, é o jeito de não perder o que está na tela. */}
      {action && (
        <button type="button" className="button secondary" onClick={() => downloadData(store.data)}>
          Baixar uma cópia
        </button>
      )}
      {action === 'reload' && reloadFailed && (
        <span> Não consegui guardar uma cópia, então nada foi recarregado. Confira se a pasta está acessível.</span>
      )}
    </div>
  );
}
