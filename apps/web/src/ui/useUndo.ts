import { createElement, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppData } from '../data/schema';
import type { DataStore } from '../storage/dataStore';

const UNDO_MS = 6_000;

interface Offer {
  message: string;
  before: AppData;
  after: AppData;
}

/** Desfazer por 6 s, enquanto a tela continuar aberta. */
export function useUndo(store: DataStore): { offer(message: string, before: AppData): void; banner: ReactNode } {
  const [current, setCurrent] = useState<Offer | null>(null);
  const [notice, setNotice] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const offer = (message: string, before: AppData) => {
    clearTimeout(timer.current);
    setNotice('');
    setCurrent({ message, before, after: store.data });
    timer.current = setTimeout(() => setCurrent(null), UNDO_MS);
  };

  const undo = () => {
    if (!current) return;
    clearTimeout(timer.current);
    setCurrent(null);
    // Voltar ao "antes" apagaria o que mudou depois da ação.
    if (store.data === current.after) store.update(() => current.before);
    else setNotice('Não dá mais para desfazer: algo mudou depois.');
  };

  const banner =
    current || notice
      ? createElement(
          'div',
          { role: 'status', className: 'card undo' },
          createElement('span', null, current?.message ?? notice),
          current && createElement('button', { type: 'button', className: 'button secondary', onClick: undo }, 'Desfazer'),
        )
      : null;
  return { offer, banner };
}
