import { useEffect, useRef } from 'react';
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

export function SettingsPage({ store, focusHours = false }: { store: DataStore; focusHours?: boolean }) {
  const data = useData(store);
  const hours = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focusHours) return;
    hours.current?.scrollIntoView?.({ block: 'start' });
    hours.current?.focus();
  }, [focusHours]);
  const period = currentPeriod(data);
  return (
    <>
      <section>
        <h3>Período</h3>
        <div className="card narrow">
          <PeriodForm
            key={period?.id ?? 'novo'}
            initial={period && { name: period.name, startDate: period.startDate, endDate: period.endDate }}
            submitLabel="Salvar período"
            onSubmit={(input) => store.update((d) => savePeriod(d, input, () => crypto.randomUUID()))}
          />
        </div>
      </section>
      <section>
        <h3>Compromissos</h3>
        <CommitmentSection store={store} />
      </section>
      <section>
        <h3 ref={hours} tabIndex={-1}>
          Horários para estudar
        </h3>
        {/* Recriada ao trocar o começo da semana, para mostrar a semana de hoje no novo formato. */}
        <WeekPlanner key={weekStartOf(data)} store={store} />
      </section>
      <section className="narrow">
        <h3>Planejamento</h3>
        <PlanningLimits store={store} />
      </section>
      <section className="narrow">
        <h3>Seus dados</h3>
        <DataSection store={store} />
      </section>
    </>
  );
}
