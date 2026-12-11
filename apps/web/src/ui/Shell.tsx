import { useRef, useState } from 'react';
import type { DataStore } from '../storage/dataStore';
import { CoursesPage } from './CoursesPage';
import { HomePage } from './HomePage';
import { ProgressPage } from './ProgressPage';
import { SaveStatus, type SaveActions } from './SaveStatus';
import { SettingsPage, type SettingsTab } from './SettingsPage';
import { TasksPage } from './TasksPage';
import { useUnsavedForms } from './unsaved';

const SECTIONS = ['Início', 'Atividades', 'Matérias', 'Progresso', 'Configurações'] as const;
type Section = (typeof SECTIONS)[number];

type ShellProps = { store: DataStore; folderName: string; onChooseFolder(): unknown } & SaveActions;

export function Shell({ store, folderName, onChooseFolder, ...actions }: ShellProps) {
  const [section, setSection] = useState<Section>('Início');
  /** Aumenta a cada "+ Nova atividade": a tela recomeça já com o formulário aberto. */
  const [newTask, setNewTask] = useState(0);
  /** Configurações aberta por um atalho de "Marcar horários": abre a aba de horários com o foco nela. */
  const [focusHours, setFocusHours] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('period');
  const forms = useUnsavedForms();
  const [pending, setPending] = useState<(() => unknown) | null>(null);
  /** Onde estava o foco quando o aviso apareceu: "Continuar editando" devolve para lá, e quem usa teclado não perde o lugar. */
  const focusBefore = useRef<HTMLElement | null>(null);
  const guard = (action: () => unknown) => {
    if (forms?.size) {
      focusBefore.current = document.activeElement as HTMLElement | null;
      setPending(() => action);
    } else void action();
  };
  const openHours = () =>
    guard(() => {
      setSection('Configurações');
      setFocusHours(true);
      setSettingsTab('hours');
    });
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
                  setFocusHours(false);
                  setSettingsTab('period');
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
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setPending(null);
                focusBefore.current?.focus();
              }}
            >
              Continuar editando
            </button>
          </div>
        )}
        <main key={store.id}>
          <h2>{section}</h2>
          {section === 'Atividades' && <TasksPage key={newTask} store={store} startNew={newTask > 0} onOpenSettings={openHours} />}
          {section === 'Matérias' && <CoursesPage store={store} />}
          {section === 'Configurações' && (
            <SettingsPage
              store={store}
              initialTab={settingsTab}
              onTabChange={(tab) => {
                setSettingsTab(tab);
                setFocusHours(false);
              }}
              focusHours={focusHours}
              guard={guard}
            />
          )}
          {section === 'Início' && <HomePage store={store} onOpenSettings={openHours} />}
          {section === 'Progresso' && <ProgressPage store={store} />}
        </main>
      </div>
    </div>
  );
}
