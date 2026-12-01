// Exportar e importar os dados.
import { useId, useState } from 'react';
import { parseData, type AppData } from '../data/schema';
import type { DataStore } from '../storage/dataStore';
import { downloadData } from './download';

export function DataSection({ store }: { store: DataStore }) {
  const [chosen, setChosen] = useState<AppData | null>(null);
  const [problem, setProblem] = useState('');
  const [working, setWorking] = useState(false);
  const id = useId();

  async function read(file: File) {
    setChosen(null);
    setProblem('');
    try {
      const parsed = parseData(await file.text());
      if (parsed.kind === 'ok') setChosen(parsed.data);
      else if (parsed.kind === 'newer') setProblem('Este arquivo é de uma versão mais nova do StudiPlan. Nada foi alterado.');
      else setProblem('Este arquivo não é uma cópia de dados do StudiPlan. Nada foi alterado.');
    } catch {
      setProblem('Não consegui ler o arquivo. Nada foi alterado.');
    }
  }

  async function replace(data: AppData) {
    setWorking(true);
    // Dando certo, esta tela é recriada; a mensagem de sucesso vem do store.
    if (!(await store.replace(data))) {
      setProblem('Não consegui guardar uma cópia dos dados atuais, então nada foi importado.');
      setChosen(null);
      setWorking(false);
    }
  }

  return (
    <div className="card">
      <p>
        O arquivo exportado tem os seus dados pessoais (matérias, atividades, horários) e não inclui os materiais anexados.
        Guarde-o em um lugar seguro.
      </p>
      <button type="button" className="button" onClick={() => downloadData(store.data)}>
        Exportar
      </button>
      <div className="field">
        <label htmlFor={id}>Importar arquivo</label>
        <input
          id={id}
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void read(file);
          }}
        />
      </div>
      {chosen && (
        <div role="alert" className="card unsaved">
          <span>Os dados atuais serão substituídos; uma cópia fica em backups.</span>
          <button type="button" className="button danger" disabled={working} onClick={() => void replace(chosen)}>
            Substituir os dados
          </button>
          <button type="button" className="button secondary" disabled={working} onClick={() => setChosen(null)}>
            Cancelar
          </button>
        </div>
      )}
      {problem && (
        <p role="alert" className="field-error">
          {problem}
        </p>
      )}
      {store.importBackup && !chosen && !problem && (
        <p role="status">Dados importados. Os anteriores estão em {store.importBackup}.</p>
      )}
    </div>
  );
}
