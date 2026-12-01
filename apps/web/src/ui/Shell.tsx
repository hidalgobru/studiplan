// Moldura do app aberto: barra lateral, estado de gravação e a página da seção escolhida.
import { useState } from 'react';
import type { DataStore } from '../storage/dataStore';
import { CoursesPage } from './CoursesPage';
import { SaveStatus, type SaveActions } from './SaveStatus';
import { SettingsPage } from './SettingsPage';
import { TasksPage } from './TasksPage';
import { useUnsavedForms } from './unsaved';

const SECTIONS = ['Início', 'Atividades', 'Matérias', 'Progresso', 'Configurações'] as const;
type Section = (typeof SECTIONS)[number];

type ShellProps = { store: DataStore; folderName: string; onChooseFolder(): unknown } & SaveActions;

export function Shell({ store, folderName, onChooseFolder, ...actions }: ShellProps) {
  const [section, setSection] = useState<Section>('Início');
  /** Aumenta a cada "+ Nova atividade": a tela recomeça já com o formulário aberto. */
  const [newTask, setNewTask] = useState(0);
  const forms = useUnsavedForms();
  /** Ação que espera a pessoa confirmar que pode descartar o que digitou. */
  const [pending, setPending] = useState<(() => unknown) | null>(null);
  const guard = (action: () => unknown) => {
    if (forms?.size) setPending(() => action);
    else void action();
  };
  return (
    <div className="shell">
      <aside className="sidebar">
        <h1>StudiPlan</h1>
        <button
          type="button"
          className="button new-task"
          onClick={() =>
            guard(() => {
              setSection('Atividades');
              setNewTask((n) => n + 1);
            })
          }
        >
          + Nova atividade
        </button>
        <nav aria-label="Seções">
          {SECTIONS.map((name) => (
            <button key={name} type="button" aria-current={name === section ? 'page' : undefined} onClick={() =>
                name !== section &&
                guard(() => {
                  setSection(name);
                  setNewTask(0);
                })
              }>
              {name}
            </button>
          ))}
        </nav>
        <div className="folder">
          <p>Pasta: {folderName}</p>
          <button type="button" className="button secondary" onClick={() => guard(onChooseFolder)}>
            Trocar de pasta
          </button>
        </div>
      </aside>
      <div className="content">
        <SaveStatus store={store} {...actions} />
        {pending && (
          <div role="alert" className="card unsaved">
            <span>Há alterações não salvas nesta tela.</span>
            <button
              type="button"
              className="button danger"
              onClick={() => {
                setPending(null);
                void pending();
              }}
            >
              Descartar alterações
            </button>
            <button type="button" className="button secondary" onClick={() => setPending(null)}>
              Continuar editando
            </button>
          </div>
        )}
        <main key={store.id}>
          <h2>{section}</h2>
          {section === 'Atividades' && <TasksPage key={newTask} store={store} startNew={newTask > 0} />}
          {section === 'Matérias' && <CoursesPage store={store} />}
          {section === 'Configurações' && <SettingsPage store={store} />}
          {(section === 'Início' || section === 'Progresso') && <p>Em construção.</p>}
        </main>
      </div>
    </div>
  );
}
