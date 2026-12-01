// Refaz o plano quando muda algo que o afeta e quando o app é aberto (ou volta a ser visto) em um novo dia.
import { useEffect } from 'react';
import type { AppData } from '../data/schema';
import { todayOf } from '../domain/clock';
import { planSignature, replan } from '../domain/planning';
import type { DataStore } from '../storage/dataStore';

/** Sem atividade aberta nem bloco não há o que planejar, e nada precisa ser gravado. */
const hasPlan = (data: AppData) => data.blocks.length > 0 || data.tasks.some((t) => t.status === 'open');

export function useAutoReplan(store: DataStore): void {
  useEffect(() => {
    const run = () => store.update((d) => replan(d, new Date(), () => crypto.randomUUID()));
    const runIfNewDay = () => {
      if (store.data.lastPlannedOn !== todayOf(new Date()) && hasPlan(store.data)) run();
    };
    let signature = planSignature(store.data);
    runIfNewDay();
    const unsubscribe = store.subscribe(() => {
      const next = planSignature(store.data);
      if (next === signature) return;
      // Guardada antes de replanejar: a própria gravação do plano chama este aviso de novo.
      signature = next;
      if (hasPlan(store.data)) run();
    });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runIfNewDay();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [store]);
}
