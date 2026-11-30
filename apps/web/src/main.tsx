import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { browserEnv } from './session/browserEnv';
import { Session } from './session/session';
import { App } from './ui/App';
import './ui/styles.css';

const session = new Session(browserEnv());
void session.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App session={session} />
  </StrictMode>,
);
