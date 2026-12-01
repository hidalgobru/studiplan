// Atividades: cadastrar e ver o plano.
import { useState } from 'react';
import { saveTask, type TaskInput } from '../domain/tasks';
import type { DataStore } from '../storage/dataStore';
import { PlanSummary } from './PlanSummary';
import { TaskForm } from './TaskForm';
import { useData } from './useData';

export function TasksPage({ store, startNew }: { store: DataStore; startNew?: boolean }) {
  const data = useData(store);
  // null = formulário fechado; { id: null } = atividade nova
  const [editing, setEditing] = useState<{ id: string | null } | null>(startNew ? { id: null } : null);
  const [savedId, setSavedId] = useState<string | null>(null);

  if (editing) {
    return (
      <TaskForm
        data={data}
        taskId={editing.id}
        onCancel={() => setEditing(null)}
        onSave={(input: TaskInput) => {
          store.update((d) => {
            const saved = saveTask(d, input, editing.id, new Date(), () => crypto.randomUUID());
            setSavedId(saved.id);
            return saved.data;
          });
          setEditing(null);
        }}
      />
    );
  }

  if (savedId) {
    return (
      <>
        <p role="status">Atividade salva.</p>
        <PlanSummary data={data} taskId={savedId} />
        <button type="button" className="button secondary" onClick={() => setSavedId(null)}>
          Ver todas as atividades
        </button>
      </>
    );
  }

  return <PlanSummary data={data} />;
}
