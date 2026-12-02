import type { Alternative } from '@studiplan/planner';
import { computePlan, shortageText } from '../domain/planning';
import { applyAlternative } from '../domain/tasks';
import type { DataStore } from '../storage/dataStore';
import { useData } from './useData';

interface AlternativesViewProps {
  store: DataStore;
  onBack(): void;
  onOpenSettings(): void;
}

export function AlternativesView({ store, onBack, onOpenSettings }: AlternativesViewProps) {
  const data = useData(store);
  const result = computePlan(data, new Date());
  const shortage = shortageText(data, result, new Date());
  const title = (taskId?: string) => data.tasks.find((t) => t.id === taskId)?.title ?? '';
  const apply = (alt: Alternative) => store.update((d) => applyAlternative(d, alt, new Date(), () => crypto.randomUUID()));

  const action = (alt: Alternative) => {
    switch (alt.kind) {
      case 'reduce-scope':
        return (
          <button type="button" className="button" aria-label={`Aplicar redução de ${title(alt.taskId)}`} onClick={() => apply(alt)}>
            Aplicar
          </button>
        );
      case 'extend-due':
        return (
          <button type="button" className="button" aria-label={`Aplicar novo prazo de ${title(alt.taskId)}`} onClick={() => apply(alt)}>
            Aplicar
          </button>
        );
      case 'free-time':
      case 'use-reserve':
        return (
          <button type="button" className="button secondary" aria-label="Ajustar horários em Configurações" onClick={onOpenSettings}>
            Ir para Configurações
          </button>
        );
      default:
        return null;
    }
  };

  return (
    <section>
      <button type="button" className="button secondary" onClick={onBack}>
        Voltar ao início
      </button>
      <h3>Alternativas</h3>
      {result.deficits.length === 0 ? (
        <p role="status">Tudo cabe na sua disponibilidade.</p>
      ) : (
        <>
          {shortage.lines.length === 0 ? (
            <p className="warning">{shortage.summary}</p>
          ) : (
            <ul className="warning">
              {shortage.lines.map((d) => (
                <li key={d.taskId}>{d.reason}</li>
              ))}
            </ul>
          )}
          <p>O app não escolhe por você. Ao aplicar, a atividade muda e o plano é refeito.</p>
          <ul className="list">
            {result.alternatives.map((alt, i) => (
              <li key={i} className="card">
                <span>{alt.description}</span>
                <div className="actions">{action(alt)}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
