// Telas mostradas antes de os dados estarem carregados: uma para cada estado da Session.
import type { ReactNode } from 'react';
import type { Session, SessionState } from '../session/session';

type OpeningState = Exclude<SessionState, { kind: 'ready' }>;

const Button = ({ onClick, children, secondary }: { onClick: () => unknown; children: ReactNode; secondary?: boolean }) => (
  <button type="button" className={secondary ? 'button secondary' : 'button'} onClick={() => void onClick()}>
    {children}
  </button>
);

function content(state: OpeningState, session: Session): ReactNode {
  const otherFolder = (
    <Button secondary onClick={() => session.chooseFolder()}>
      Escolher outra pasta
    </Button>
  );
  switch (state.kind) {
    case 'loading':
      return <p>Abrindo…</p>;
    case 'unsupported':
      return (
        <p>
          Abra o StudiPlan no Google Chrome ou no Microsoft Edge. Este navegador não permite guardar os dados numa pasta
          do computador.
        </p>
      );
    case 'other-tab':
      return <p>O StudiPlan já está aberto em outra aba. Feche a outra aba e recarregue esta página.</p>;
    case 'choose-folder':
      return (
        <>
          <h2>Escolha onde guardar seus dados</h2>
          <p>
            Tudo fica numa pasta do seu computador, em um arquivo chamado studiplan.json, com cópias de segurança. Nada é
            enviado para a internet. Para usar em outro computador, copie a pasta.
          </p>
          <p>
            Crie ou escolha uma pasta local comum, como <strong>Documentos/StudiPlan</strong>. Evite pastas sincronizadas
            (OneDrive, Google Drive), que podem gerar conflitos.
          </p>
          <Button onClick={() => session.chooseFolder()}>Escolher pasta</Button>
        </>
      );
    case 'reauthorize':
      return (
        <>
          <p>
            Seus dados estão na pasta <strong>{state.folderName}</strong>. O navegador pede um clique para liberar o
            acesso.
          </p>
          <Button onClick={() => session.reauthorize()}>Continuar com meus dados</Button>
          {otherFolder}
        </>
      );
    case 'recover':
      return (
        <>
          <h2>{state.reason === 'corrupt' ? 'O arquivo de dados está corrompido' : 'Não encontrei seus dados nesta pasta'}</h2>
          <p>
            Pasta: <strong>{state.folderName}</strong>. Nada foi apagado nem sobrescrito.
          </p>
          {state.backup && <Button onClick={() => session.restore()}>Restaurar a cópia mais recente</Button>}
          {otherFolder}
          <Button secondary onClick={() => session.startFresh()}>
            Começar do zero
          </Button>
        </>
      );
    case 'newer-version':
      return (
        <>
          <p>
            Estes dados foram salvos por uma versão mais nova do StudiPlan. Baixe a versão atual para abri-los. Nada foi
            alterado.
          </p>
          {otherFolder}
        </>
      );
    case 'error':
      return (
        <>
          <p role="alert">{state.message}</p>
          <Button onClick={() => session.start()}>Tentar de novo</Button>
          {otherFolder}
        </>
      );
  }
}

export function OpeningScreen({ state, session }: { state: OpeningState; session: Session }) {
  return (
    <main className="opening">
      <h1>StudiPlan</h1>
      {content(state, session)}
    </main>
  );
}
