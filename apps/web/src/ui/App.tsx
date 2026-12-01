import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Session } from '../session/session';
import type { DataStore } from '../storage/dataStore';
import { OpeningScreen } from './screens';
import { Shell } from './Shell';
import { UnsavedContext, type UnsavedForms } from './unsaved';
import { useAutoReplan } from './useAutoReplan';
import { useData } from './useData';
import { Welcome } from './Welcome';

/** Grava ao esconder a aba e avisa antes de fechar com algo ainda não gravado. */
function useSaveOnLeave(store: DataStore | null, forms: UnsavedForms) {
  useEffect(() => {
    if (!store) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void store.flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (store.status.kind !== 'saved' || forms.size > 0) event.preventDefault();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [store, forms]);
}

/** App com os dados carregados: boas-vindas na primeira vez, depois a navegação. */
function Opened({ session, store, folderName }: { session: Session; store: DataStore; folderName: string }) {
  const data = useData(store);
  useAutoReplan(store);
  const chooseFolder = () => session.chooseFolder();

  if (data.onboardingCompletedAt === null) {
    return <Welcome key={store.id} store={store} folderName={folderName} onChooseFolder={chooseFolder} />;
  }
  return (
    <Shell
      store={store}
      folderName={folderName}
      onChooseFolder={chooseFolder}
      onReload={() => session.reload()}
      onGrantPermission={() => session.grantPermission()}
    />
  );
}

export function App({ session }: { session: Session }) {
  const state = useSyncExternalStore(session.subscribe, () => session.state);
  const [forms] = useState<UnsavedForms>(() => new Set());
  useSaveOnLeave(state.kind === 'ready' ? state.store : null, forms);

  if (state.kind !== 'ready') return <OpeningScreen state={state} session={session} />;
  return (
    <UnsavedContext.Provider value={forms}>
      <Opened session={session} store={state.store} folderName={state.folderName} />
    </UnsavedContext.Provider>
  );
}
