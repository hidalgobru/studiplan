import { useEffect, useSyncExternalStore } from 'react';
import type { PeriodInput } from '../domain/period';
import type { Session } from '../session/session';
import type { DataStore } from '../storage/dataStore';
import { PeriodStep } from './PeriodStep';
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

/** App com os dados carregados: boas-vindas na primeira vez, depois a navegação. */
function Opened({ session, store, folderName }: { session: Session; store: DataStore; folderName: string }) {
  const data = useSyncExternalStore(store.subscribe, () => store.data);

  function finishWelcome(period?: PeriodInput) {
    store.update((d) => ({
      ...d,
      periods: period ? [...d.periods, { id: crypto.randomUUID(), ...period }] : d.periods,
      onboardingCompletedAt: new Date().toISOString(),
    }));
  }

  const chooseFolder = () => session.chooseFolder();

  if (data.onboardingCompletedAt === null) {
    return (
      <PeriodStep
        folderName={folderName}
        onChooseFolder={chooseFolder}
        onSave={finishWelcome}
        onSkip={() => finishWelcome()}
      />
    );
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
  useSaveOnLeave(state.kind === 'ready' ? state.store : null);

  if (state.kind !== 'ready') return <OpeningScreen state={state} session={session} />;
  return <Opened session={session} store={state.store} folderName={state.folderName} />;
}
