import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { weekStartOf } from '../data/schema';
import { setFree } from '../domain/availability';
import { todayOf } from '../domain/clock';
import { currentPeriod, savePeriod } from '../domain/period';
import type { DataStore } from '../storage/dataStore';
import { AvailabilityGrid } from './AvailabilityGrid';
import { CommitmentSection } from './CommitmentSection';
import { DataSection } from './DataSection';
import { PeriodForm } from './PeriodForm';
import { PlanningLimits } from './PlanningLimits';
import { useData } from './useData';
import { WeekPlanner } from './WeekPlanner';

/** A grade da rotina ligada ao store, gravando a cada clique; usada nas boas-vindas. */
export function StoredAvailabilityGrid({ store }: { store: DataStore }) {
  const data = useData(store);
  return (
    <AvailabilityGrid
      data={data}
      today={todayOf(new Date())}
      onPaint={(weekday, window, free) =>
        store.update((d) => ({ ...d, availabilityRules: setFree(d.availabilityRules, weekday, window, free) }))
      }
    />
  );
}

const TABS = [
  ['period', 'Período'],
  ['commitments', 'Compromissos'],
  ['hours', 'Horários para estudar'],
  ['planning', 'Planejamento'],
  ['data', 'Seus dados'],
] as const;
export type SettingsTab = (typeof TABS)[number][0];

interface SettingsPageProps {
  store: DataStore;
  /** A aba em que começa; o Shell guarda a última para ela sobreviver à troca de dados (importar, recarregar). */
  initialTab?: SettingsTab;
  onTabChange?(tab: SettingsTab): void;
  /** Aberta pelo atalho "Marcar horários": o foco vai para a aba de horários. */
  focusHours?: boolean;
  /** Pergunta antes de trocar de aba se há algo não salvo; o Shell passa o mesmo que protege a troca de seção. */
  guard?(action: () => unknown): void;
}

export function SettingsPage({
  store,
  initialTab = 'period',
  onTabChange,
  focusHours = false,
  guard = (action) => void action(),
}: SettingsPageProps) {
  const data = useData(store);
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const buttons = useRef(new Map<SettingsTab, HTMLButtonElement>());
  useEffect(() => {
    if (focusHours) buttons.current.get('hours')?.focus();
  }, [focusHours]);
  const period = currentPeriod(data);

  const select = (next: SettingsTab) => {
    if (next === tab) return;
    guard(() => {
      setTab(next);
      onTabChange?.(next);
      buttons.current.get(next)?.focus();
    });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const index = TABS.findIndex(([id]) => id === tab);
    const targets: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(TABS[(target + TABS.length) % TABS.length]![0]);
  };

  return (
    <>
      <div role="tablist" aria-label="Configurações" className="tabs" onKeyDown={onKeyDown}>
        {TABS.map(([id, label]) => (
          <button
            key={id}
            ref={(el) => void (el ? buttons.current.set(id, el) : buttons.current.delete(id))}
            type="button"
            role="tab"
            id={`settings-tab-${id}`}
            aria-selected={tab === id}
            // Só o painel da aba ativa existe na página.
            aria-controls={tab === id ? `settings-panel-${id}` : undefined}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => select(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <section role="tabpanel" id={`settings-panel-${tab}`} aria-labelledby={`settings-tab-${tab}`} className="tab-panel">
        {tab === 'period' && (
          <div className="card narrow">
            <PeriodForm
              key={period?.id ?? 'novo'}
              initial={period && { name: period.name, startDate: period.startDate, endDate: period.endDate }}
              submitLabel="Salvar período"
              onSubmit={(input) => store.update((d) => savePeriod(d, input, () => crypto.randomUUID()))}
            />
          </div>
        )}
        {tab === 'commitments' && <CommitmentSection store={store} />}
        {/* Recriada ao trocar o começo da semana, para mostrar a semana de hoje no novo formato. */}
        {tab === 'hours' && <WeekPlanner key={weekStartOf(data)} store={store} />}
        {tab === 'planning' && (
          <div className="narrow">
            <PlanningLimits store={store} />
          </div>
        )}
        {tab === 'data' && (
          <div className="narrow">
            <DataSection store={store} />
          </div>
        )}
      </section>
    </>
  );
}
