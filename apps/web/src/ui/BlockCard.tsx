import type { AppData, StoredBlock } from '../data/schema';
import { couldNotDo, markDone, releaseBlock, undoDone } from '../domain/blocks';
import { formatClock } from '../domain/clock';
import { formatDay } from '../domain/dates';
import type { DataStore } from '../storage/dataStore';

export const formatSlot = (b: { date: string; start: number; end: number }) =>
  `${formatDay(b.date)} · ${formatClock(b.start)}–${formatClock(b.end)}`;

export interface BlockActions {
  onUndoable(message: string, before: AppData): void;
  /** Abre o modal; `choose` vai direto para "Escolher outro horário". */
  onNoRoom(blockId: string, choose?: boolean): void;
}

interface BlockCardProps extends BlockActions {
  store: DataStore;
  block: StoredBlock;
  title: string;
  showDate?: boolean;
  showExplanation?: boolean;
}

export function BlockCard({ store, block, title, showDate, showExplanation, onUndoable, onNoRoom }: BlockCardProps) {
  const when = showDate ? formatSlot(block) : `${formatClock(block.start)}–${formatClock(block.end)}`;
  const name = `${title}, ${formatSlot(block)}`;
  const newId = () => crypto.randomUUID();

  const couldNot = () => {
    const before = store.data;
    const result = couldNotDo(before, block.id, new Date(), newId);
    if (result.kind === 'no-room') return onNoRoom(block.id);
    store.update(() => result.data);
    onUndoable(`Movido para ${formatSlot(result.to)}.`, before);
  };

  const release = () => {
    const before = store.data;
    store.update((d) => releaseBlock(d, block.id, new Date(), newId));
    onUndoable('Bloco liberado; o tempo voltou para o plano.', before);
  };

  return (
    <div className={`block-card ${block.status}`}>
      <div>
        <strong className="slot-time">{when}</strong> · <span className="block-title">{title}</span>
        {block.status === 'done' && <span className="badge done-badge">feito</span>}
        {block.status === 'conflict' && <span className="badge conflict">⚠ em conflito</span>}
        {block.noMargin && <span className="badge">sem folga</span>}
        {block.locked && block.status !== 'done' && <span className="badge">fixado</span>}
        {showExplanation && <div className="muted">{block.explanation}</div>}
      </div>
      <div className="actions">
        {block.status === 'done' ? (
          <button
            type="button"
            className="button secondary"
            aria-label={`Desfazer feito: ${name}`}
            onClick={() => store.update((d) => undoDone(d, block.id, new Date()))}
          >
            Desfazer
          </button>
        ) : (
          <>
            <button
              type="button"
              className="button"
              aria-label={`Feito: ${name}`}
              onClick={() => store.update((d) => markDone(d, block.id, new Date(), newId))}
            >
              Feito
            </button>
            {block.status === 'conflict' ? (
              <>
                <button type="button" className="button secondary" aria-label={`Escolher outro horário: ${name}`} onClick={() => onNoRoom(block.id, true)}>
                  Escolher outro horário
                </button>
                <button type="button" className="button secondary" aria-label={`Liberar: ${name}`} onClick={release}>
                  Liberar
                </button>
              </>
            ) : (
              <button type="button" className="button secondary" aria-label={`Não consegui: ${name}`} onClick={couldNot}>
                Não consegui
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
