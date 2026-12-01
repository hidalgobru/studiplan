// Boas-vindas, passo 2: o período letivo. (O passo 1, a pasta, é a tela "choose-folder".)
import type { PeriodInput } from '../domain/period';
import { PeriodForm } from './PeriodForm';

interface PeriodStepProps {
  initial?: PeriodInput;
  folderName: string;
  onChooseFolder(): unknown;
  onSave(period: PeriodInput): void;
  onSkip(): void;
}

export function PeriodStep({ initial, folderName, onChooseFolder, onSave, onSkip }: PeriodStepProps) {
  return (
    <main className="opening">
      <h1>StudiPlan</h1>
      <p className="muted">Passo 2 de 5</p>
      <h2>Qual é o seu período letivo?</h2>
      <p>As aulas valem só entre essas datas. Você pode pular e informar depois.</p>
      <PeriodForm initial={initial} submitLabel="Salvar e continuar" onSubmit={onSave}>
        <button type="button" className="button secondary" onClick={onSkip}>
          Pular
        </button>
      </PeriodForm>
      <p className="folder">
        Pasta: <strong>{folderName}</strong>. Já usava o StudiPlan e isto está vazio? Talvez seja outra pasta.
      </p>
      <button type="button" className="button secondary" onClick={() => void onChooseFolder()}>
        Escolher outra pasta
      </button>
    </main>
  );
}
