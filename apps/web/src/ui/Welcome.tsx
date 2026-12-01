// Boas-vindas depois de escolhida a pasta: período → matérias → disponibilidade → primeira atividade.
import { useState, type ReactNode } from 'react';
import { currentPeriod, savePeriod, type PeriodInput } from '../domain/period';
import { saveTask, type TaskInput } from '../domain/tasks';
import type { DataStore } from '../storage/dataStore';
import { CommitmentSection } from './CommitmentSection';
import { CoursesPage } from './CoursesPage';
import { PeriodStep } from './PeriodStep';
import { PlanSummary } from './PlanSummary';
import { StoredAvailabilityGrid } from './SettingsPage';
import { TaskForm } from './TaskForm';
import { useData } from './useData';

type Step = 'period' | 'courses' | 'availability' | 'task';

interface WelcomeProps {
  store: DataStore;
  folderName: string;
  onChooseFolder(): unknown;
}

/** Cartão de um passo. Com um formulário aberto, os botões de navegação somem para não descartá-lo. */
function StepCard(props: { number: number; title: string; formOpen: boolean; onBack(): void; next: ReactNode; children: ReactNode }) {
  return (
    <main className="opening wide">
      <h1>StudiPlan</h1>
      <p className="muted">Passo {props.number} de 5</p>
      <h2>{props.title}</h2>
      {props.children}
      {!props.formOpen && (
        <div className="actions step-actions">
          <button type="button" className="button secondary" onClick={props.onBack}>
            Voltar
          </button>
          {props.next}
        </div>
      )}
    </main>
  );
}

export function Welcome({ store, folderName, onChooseFolder }: WelcomeProps) {
  const data = useData(store);
  // Reabrindo no meio, quem já salvou o período continua das matérias.
  const [step, setStep] = useState<Step>(() => (currentPeriod(store.data) ? 'courses' : 'period'));
  const [formOpen, setFormOpen] = useState(false);
  const go = (next: Step) => {
    setFormOpen(false);
    setStep(next);
  };

  const finish = () => store.update((d) => ({ ...d, onboardingCompletedAt: new Date().toISOString() }));
  const period = currentPeriod(data);

  if (step === 'period') {
    return (
      <PeriodStep
        folderName={folderName}
        onChooseFolder={onChooseFolder}
        initial={period && { name: period.name, startDate: period.startDate, endDate: period.endDate }}
        onSave={(input: PeriodInput) => {
          store.update((d) => savePeriod(d, input, () => crypto.randomUUID()));
          go('courses');
        }}
        onSkip={() => go('courses')}
      />
    );
  }

  if (step === 'courses') {
    return (
      <StepCard
        number={3}
        title="Suas matérias"
        formOpen={formOpen}
        onBack={() => go('period')}
        next={
          <button type="button" className="button" onClick={() => go('availability')}>
            {data.courses.length ? 'Continuar' : 'Pular'}
          </button>
        }
      >
        <CoursesPage store={store} onFormOpen={setFormOpen} />
      </StepCard>
    );
  }

  if (step === 'availability') {
    return (
      <StepCard
        number={4}
        title="Quando você pode estudar?"
        formOpen={formOpen}
        onBack={() => go('courses')}
        next={
          <button type="button" className="button" onClick={() => go('task')}>
            {data.availabilityRules.length ? 'Continuar' : 'Pular'}
          </button>
        }
      >
        <h3>Compromissos</h3>
        <p>Estágio, academia, consultas… o plano não marca estudo em cima deles.</p>
        <CommitmentSection store={store} onFormOpen={setFormOpen} />
        <h3>Horários livres</h3>
        <StoredAvailabilityGrid store={store} />
      </StepCard>
    );
  }

  return (
    <StepCard
      number={5}
      title="Primeira atividade"
      formOpen={formOpen}
      onBack={() => go('availability')}
      next={
        <button type="button" className="button" onClick={finish}>
          {data.tasks.length ? 'Concluir' : 'Pular'}
        </button>
      }
    >
      {formOpen ? (
        <TaskForm
          data={data}
          taskId={null}
          onCancel={() => setFormOpen(false)}
          onSave={(input: TaskInput) => {
            store.update((d) => saveTask(d, input, null, new Date(), () => crypto.randomUUID()).data);
            setFormOpen(false);
          }}
        />
      ) : (
        <>
          <p>Um trabalho ou uma prova que já está no seu radar. O plano de estudo aparece na hora.</p>
          {data.tasks.length > 0 && <PlanSummary data={data} howToPaint="Volte ao passo anterior para marcar." />}
          <button type="button" className="button secondary" onClick={() => setFormOpen(true)}>
            + Nova atividade
          </button>
        </>
      )}
    </StepCard>
  );
}
