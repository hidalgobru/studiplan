import { useEffect } from 'react';
import type { AppData } from '../data/schema';
import { pendingBlocks } from '../domain/blocks';
import { todayOf } from '../domain/clock';
import { planSignature, replan } from '../domain/planning';
import type { DataStore } from '../storage/dataStore';

const hasPlan = (data: AppData) => data.blocks.length > 0 || data.tasks.some((t) => t.status === 'open');

/**
 * Replaneja quando muda algo que afeta o plano e quando começa um novo dia. O do novo dia espera as
 * pendências: replanejar antes de saber o que foi estudado reagendaria um estudo já feito.
 */
export function useAutoReplan(store: DataStore): void {
  useEffect(() => {
    const newId = () => crypto.randomUUID();
    const runIfNewDay = () => {
      const now = new Date();
      const data = store.data;
      if (data.lastPlannedOn !== todayOf(now) && hasPlan(data) && pendingBlocks(data, now).length === 0) {
        store.update((d) => replan(d, now, newId));
      }
    };
    let signature = planSignature(store.data);
    runIfNewDay();
    const unsubscribe = store.subscribe(() => {
      const next = planSignature(store.data);
      if (next === signature) return runIfNewDay();
      // Atualizada antes de gravar: a própria gravação do plano dispara este aviso de novo.
      signature = next;
      if (!hasPlan(store.data)) return;
      const now = new Date();
      const waiting = pendingBlocks(store.data, now).length > 0;
      // Com pendências, o dia continua marcado como não replanejado, para replanejar quando elas acabarem.
      store.update((d) => ({ ...replan(d, now, newId), ...(waiting ? { lastPlannedOn: d.lastPlannedOn } : {}) }));
    });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runIfNewDay();
    };
    const timer = setInterval(runIfNewDay, 60_000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', runIfNewDay);
    return () => {
      unsubscribe();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', runIfNewDay);
    };
  }, [store]);
}
