import { useEffect, useSyncExternalStore } from 'react';
import type { Session } from '../session/session';
import type { DataStore } from '../storage/dataStore';
import { OpeningScreen } from './screens';
import { Shell } from './Shell';

/** Grava ao esconder a aba e avisa antes de fechar com algo ainda não gravado. */
function useSaveOnLeave(store: DataStore | null) {
  useEffect(() => {
    if (!store) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void store.flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (store.status.kind !== 'saved') event.preventDefault();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [store]);
}

export function App({ session }: { session: Session }) {
  const state = useSyncExternalStore(session.subscribe, () => session.state);
  useSaveOnLeave(state.kind === 'ready' ? state.store : null);

  if (state.kind !== 'ready') return <OpeningScreen state={state} session={session} />;
  return (
    <Shell
      store={state.store}
      folderName={state.folderName}
      onReload={() => session.reload()}
      onGrantPermission={() => session.grantPermission()}
    />
  );
}
