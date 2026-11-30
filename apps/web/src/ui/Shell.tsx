// Moldura do app aberto: barra lateral, estado de gravação e a página da seção escolhida.
import { useState } from 'react';
import type { DataStore } from '../storage/dataStore';
import { SaveStatus, type SaveActions } from './SaveStatus';

const SECTIONS = ['Início', 'Atividades', 'Matérias', 'Progresso', 'Configurações'] as const;
type Section = (typeof SECTIONS)[number];

export function Shell({ store, folderName, ...actions }: { store: DataStore; folderName: string } & SaveActions) {
  const [section, setSection] = useState<Section>('Início');
  return (
    <div className="shell">
      <aside className="sidebar">
        <h1>StudiPlan</h1>
        <button type="button" className="button" disabled title="Chega na próxima versão">
          + Nova atividade
        </button>
        <nav aria-label="Seções">
          {SECTIONS.map((name) => (
            <button key={name} type="button" aria-current={name === section ? 'page' : undefined} onClick={() => setSection(name)}>
              {name}
            </button>
          ))}
        </nav>
        <p className="folder">Pasta: {folderName}</p>
      </aside>
      <div className="content">
        <SaveStatus store={store} {...actions} />
        <main>
          <h2>{section}</h2>
          <p>Em construção.</p>
        </main>
      </div>
    </div>
  );
}
