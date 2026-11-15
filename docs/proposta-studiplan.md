# StudiPlan — Proposta estruturada (v0.3, para aprovação)

Data: 2026-11-14 · Status: **rascunho para aprovação — nada do produto foi implementado**

## Mudanças da v0.2 para a v0.3 (decisões da autora)

- **Persistência real é requisito.** Os dados não podem depender só do armazenamento interno do navegador.
- **Opção B escolhida:** HTML único + **File System Access API**. Os dados vivem em **arquivos JSON numa pasta escolhida pelo usuário** (fonte da verdade). O IndexedDB vira apenas cache de leitura rápida.
- **Navegadores suportados: Chrome e Edge** (Chromium). Firefox e Safari ficam fora do escopo inicial (a API não existe neles); o app detecta e avisa.
- **Sistema operacional: Windows primeiro** (o Edge já vem instalado). macOS e Linux funcionam em Chrome/Edge, mas não serão testados no início.
- Executável com servidor local (opção A) **descartado**: evita o aviso de "app não assinado".

## Mudanças da v0.1 para a v0.2 (decisões da autora)

- **Sem entrevistas.** A validação vem do uso real (dogfooding) e dos dados que o app registra.
- **Uso local, sem servidor.** O app roda 100% no computador do estudante; nenhum dado sai da máquina.
- **Dois caminhos de uso** (mesmo código, mesmo build):
  1. *Para qualquer pessoa:* baixar `StudiPlan.html` em Releases do GitHub e abrir com dois cliques.
  2. *Para quem programa:* `git clone`, `npm install`, `npm run dev`.
- **Público:** estudantes de graduação do Brasil. **Sem tratamento específico de variações entre universidades**; apenas pt-BR e o fuso do computador. Período letivo é só um intervalo de datas livres.
- **Usuária inicial:** apenas a autora.
- Saem: autenticação, contas, LGPD de servidor, PostgreSQL, hospedagem, entrevistas e protótipo de pesquisa.

---

## 0. Leitura crítica (o que eu questiono)

1. **A hipótese central continua não validada.** O plano só ajuda se o estudante estima esforço e mantém os dados atualizados. Mitigação: onboarding curto, valores padrão, estimativa como faixa editável, e registro de estimado vs. real desde o dia 1.
2. **"Serve para todos" a partir de um único usuário é um viés.** Não dá para garantir. Mitigação: não codificar suposições; tudo que varia entre pessoas (horários, tipos de atividade, limites diários, buffer) é configurável.
3. **Perda de dados é o maior risco técnico** num app local (ver seção 4.4). Os dados ficam em arquivos reais, com cópias rotativas. O custo é restringir o app a Chrome/Edge.
4. **Custo de entrada.** Meta: primeiro plano útil em até ~10 minutos.
5. **Sem IA/LLM no MVP.** O planner é determinístico e explicável.
6. **Interface mobile-first** (estudantes usam muito o celular), mesmo sendo um app local. A distribuição por HTML único precisa ser testada também em tablet/celular; o caminho principal é o computador.

### Lacunas ainda abertas

| Lacuna | Por que importa |
|---|---|
| Tempo semanal da autora para o projeto | Define o ritmo e o tamanho do MVP |
| Critério de sucesso (uso próprio por N semanas?) | Define quando ajustar ou parar |
| ~~Navegadores-alvo~~ | **Resolvido:** Chrome e Edge, Windows primeiro |
| Licença do repositório (MIT? outra?) | Necessária para publicar no GitHub |

---

## 1. Validação sem entrevistas

### 1.1 Hipóteses e como serão observadas pelos próprios dados do app

| # | Hipótese | Evidência que refuta |
|---|---|---|
| H1 | Dificuldade em distribuir atividades ao longo do semestre | A autora não usa o plano após 2 semanas |
| H2 | Subestimação de tempo | Estimado ≈ real (±25%) na maioria das atividades registradas |
| H3 | Prazos concentrados causam sobrecarga | O app raramente detecta sobrecarga em semanas reais |
| H4 | Replanejamento é doloroso nas ferramentas atuais | Replanejar no StudiPlan não é mais fácil que na ferramenta anterior |
| H5 | Plano por disponibilidade + esforço é útil | Planos aceitos são em maioria desfeitos/ignorados |
| H6 | Ver progresso ajuda | Tela de progresso não é aberta |

### 1.2 Instrumentação local (sem enviar nada para fora)

O app guarda localmente: estimado vs. real por atividade, planos propostos vs. aceitos, blocos cumpridos/pulados, replanejamentos e semanas com sobrecarga. Uma tela de "Meus números" mostra isso à própria pessoa. Nada é coletado remotamente.

### 1.3 Critérios de decisão (propostos; ajustáveis)

| Resultado após 3 semanas de uso real | Decisão |
|---|---|
| Plano aceito e seguido em ≥ 60% das semanas | Continuar |
| Estimativas erram > 30% na maioria das atividades | H2 confirmada; investir em calibração |
| Plano ignorado após a semana 2 | Reduzir fricção (modificar) ou abandonar o planner automático |
| Semanas sem sobrecarga detectada | H3 fraca; rever o foco do produto |

### 1.4 Quando abrir a outras pessoas

Depois de 2–3 semanas de uso próprio, compartilhar com 3–5 colegas e observar uso real (montaram um plano? voltaram na semana seguinte?). Sem entrevistas.

### 1.5 Concorrentes (a verificar)

MyStudyLife, Shovel, Notion e TickTick: o que sei vem de conhecimento prévio e **precisa ser conferido** testando cada um com o cenário de 3 atividades, 11 h de trabalho e 8 h disponíveis. Lacuna candidata, não afirmada: *replanejamento consciente de capacidade com explicação*, em app local e privado.

---

## 2. Escopo funcional

### MVP

| Item | Decisão |
|---|---|
| Período letivo (nome + data inicial + final) | Entra |
| Disciplinas | Entra (nome, cor) |
| Horário de aulas | Entra como **compromisso recorrente** |
| Atividades (tipo, prazo, prioridade, esforço, status) | Entra |
| Disponibilidade semanal recorrente + exceções pontuais | Entra |
| Planejamento determinístico com explicação | Entra |
| Detecção de sobrecarga com alternativas | Entra |
| Replanejamento com diff (aceitar/editar/recusar) | Entra |
| Progresso: planejado vs. executado, carga por dia | Entra (simples) |
| Backup/restauração em JSON | **Entra (obrigatório)** |

### Depois do MVP

Calibração automática de estimativas · lembretes/e-mail (exigem back-end, avaliar) · importação/exportação .ics · visão do semestre inteiro · templates por tipo de atividade.

### Fora do MVP

IA/LLM · app nativo · colaboração · gamificação · cálculo de notas/frequência · integrações com sistemas acadêmicos · pomodoro · contas e sincronização entre dispositivos.

---

## 3. Planejamento e algoritmo (determinístico, explicável, testável)

### 3.1 Entradas

- **Janela de planejamento:** semana atual + horizonte (padrão 14 dias).
- **Capacidade por dia:** disponibilidade − compromissos fixos − indisponibilidades, em unidades de 15 min.
- **Atividades pendentes:** prazo, prioridade (1–3), esforço restante (estimado − já realizado), bloco mínimo/máximo (padrão 30/120 min), início mínimo opcional.
- **Blocos travados:** executados, em andamento ou fixados pelo usuário.
- **Preferências:** teto diário, buffer de segurança (padrão 20%), dias de descanso.
- **Relógio injetado** (para testes).

### 3.2 Etapas

1. **Capacidade líquida** por dia (aplica buffer e teto diário).
2. **Teste de viabilidade por prazo:** para cada prazo *d*, soma do esforço das atividades com prazo ≤ *d* deve caber na capacidade até *d*. Violações viram **déficit** explícito.
3. **Ordenação:** prazo → prioridade (maior primeiro) → folga (capacidade até o prazo − esforço, menor primeiro) → id (desempate estável, garante determinismo). *(Alterado na v0.3: a prioridade vem antes da folga para que, entre atividades com o mesmo prazo, o déficit recaia sobre a de menor prioridade.)*
4. **Distribuição:** divide o esforço em blocos (mín–máx); aloca cada bloco no dia da janela da atividade com **menor taxa de ocupação**, desempatando pelo mais cedo; máx. 2 blocos da mesma atividade por dia.
5. **Sobrecarga:** o que não cabe não é espremido; vira déficit ligado aos prazos afetados.
6. **Explicação** por regra, por bloco e por plano.

### 3.3 Caso 11 h de trabalho / 8 h disponíveis

Saída: *"Faltam 3 h para cumprir os prazos. O Trabalho B (quinta) é o afetado."* Alternativas, sem escolher pelo usuário: (A) liberar +3 h (mostrando horários possíveis); (B) reduzir escopo/estimativa; (C) adiar a menos prioritária, se o prazo permitir; (D) entrega parcial explícita.

### 3.4 Conflitos

Bloco sobre compromisso fixo, fora da disponibilidade ou após o prazo é inválido por construção. Conflitos só surgem quando o usuário edita algo, e o bloco afetado é sinalizado.

### 3.5 Replanejamento e estabilidade

Congelado: passado, executado, fixado. Blocos válidos são reaproveitados. Só os invalidados e o esforço restante de não concluídas são recalculados. O resultado é um **diff** (movido/novo/removido) que o usuário aceita, edita ou recusa. Atividade atrasada nunca é "punida": entra com prazo vencido e o app pergunta "novo prazo?".

### 3.6 Limitações conhecidas

Heurística gulosa, não ótima; não modela fadiga, hora do dia ideal nem dependências entre atividades; depende da qualidade das estimativas. Evolução possível: programação por restrições, se a heurística mostrar limite real.

### 3.7 Como testar

- **Propriedades (fast-check):** sem sobreposição; blocos só dentro da disponibilidade; nenhum bloco após o prazo sem déficit sinalizado; soma dos blocos ≤ esforço; capacidade diária respeitada.
- **Determinismo:** mesma entrada → mesma saída.
- **Estabilidade:** sem mudanças → diff vazio; mudança pequena → diff pequeno.
- **Cenários dourados** versionados: caso 11h/8h, prazos coincidentes, atrasada, semana com exceções, mudança de horário de verão.
- O planner é função pura, sem I/O.

---

## 4. Arquitetura

### 4.1 Decisão

**App web estático (React + TypeScript + Vite), sem back-end, empacotado em HTML único. Os dados são gravados em arquivos JSON numa pasta escolhida pelo usuário (File System Access API); IndexedDB serve de cache. Planner em pacote puro separado.**

Alternativas consideradas: (A) executável local com servidor + SQLite, descartada pela autora por causa do alerta de "app não assinado" do Windows/macOS; (C) Node + SQLite, exige instalar Node; (D) Docker, pesado demais; (E) Electron/Tauri, mesmo problema de assinatura; (F) back-end hospedado, descartado por custo e por exigir contas/LGPD.

### 4.2 Diagrama

```
 Navegador do estudante
 ┌───────────────────────────────────────────┐
 │ UI React (mobile-first, pt-BR)            │
 │    │                                      │
 │ Módulos de domínio (tarefas, períodos…)   │
 │    │                       │              │
 │    ▼                       ▼              │
 │ Repositórios (Dexie)   packages/planner   │
 │    │                   (função pura)      │
 │    ▼                                      │
 │ IndexedDB (cache) ⇄ pasta do usuário      │
 │   studiplan.json + backups/ (verdade)     │
 └───────────────────────────────────────────┘
        (nenhum servidor, nenhuma rede)
```

### 4.3 Os dois caminhos de uso (mesmo build)

| Caminho | Como |
|---|---|
| **Qualquer pessoa** | Baixar `StudiPlan.html` em Releases, abrir no **Chrome ou Edge** e escolher uma pasta para os dados na primeira vez. Build em arquivo único (ex.: `vite-plugin-singlefile`), gerado e publicado por CI |
| **Quem programa** | `git clone` → `npm install` → `npm run dev` (desenvolvimento) / `npm run build` |

### 4.4 Persistência (requisito central)

**Modelo:** a fonte da verdade é uma **pasta escolhida pelo usuário** (sugestão: `Documentos/StudiPlan`), acessada via `showDirectoryPicker`. Conteúdo:

```
StudiPlan/
├─ studiplan.json          # dados atuais (com schema_version)
└─ backups/                # cópias rotativas (ex.: últimas 20 + 1 por dia nos últimos 30 dias)
```

Regras:
1. **Escrita segura:** gravar em arquivo temporário e substituir (via `createWritable`, que só efetiva ao fechar), nunca editar o arquivo no lugar; validar o JSON antes de gravar.
2. **Gravação a cada alteração** (com *debounce* curto) e ao fechar a aba quando possível.
3. **O handle da pasta é guardado no IndexedDB**, mas o Chrome/Edge **exige um clique do usuário para reautorizar a pasta em cada nova sessão**. Fluxo: abrir o app → botão "Continuar com meus dados" → permissão → carrega. Isso não pode ser removido, é limitação do navegador.
4. **Leitura:** na abertura carrega `studiplan.json`; se estiver corrompido, oferece o backup mais recente.
5. **Cache:** IndexedDB acelera a abertura, mas nunca é a única cópia. Se houver divergência, vence o arquivo da pasta.
6. **Detecção de navegador:** se a API não existir (Firefox/Safari), o app não finge funcionar: mostra uma tela clara pedindo Chrome ou Edge.
7. **Aviso na primeira abertura** explicando onde ficam os dados e que a pasta pode ser copiada para outro computador.
8. **Exportar/importar manual** em JSON continua disponível como seguro extra.

**Riscos conhecidos desta opção:**
- Só Chrome e Edge (Chromium).
- Reautorização da pasta a cada sessão.
- Se o usuário apagar ou editar a pasta fora do app, o app deve validar e avisar, e nunca sobrescrever silenciosamente.
- Duas abas abertas ao mesmo tempo podem gravar uma por cima da outra; mitigação: detectar segunda aba (BroadcastChannel/lock) e bloquear.
- Pastas de sincronização (OneDrive, Google Drive) podem gerar conflito de arquivo; o README recomenda uma pasta local comum.

**Verificação antes de apostar a arquitetura:** teste descartável no Windows, em Chrome e Edge, abrindo o HTML por `file://`, para confirmar: o seletor de pasta funciona nesse contexto; o handle persiste e é reautorizado com um clique; a escrita atômica e a rotação de backups funcionam.

### 4.5 Responsabilidades

- **UI:** apresentação e formulários; sem regra de negócio.
- **Domínio:** regras (estados da atividade, validações).
- **Planner:** `(entradas) → plano + explicações + déficits`; não lança exceções; conflitos são dados.
- **Repositórios:** único lugar que acessa o IndexedDB; migrações de esquema versionadas.
- **Backup:** serialização com versão de esquema para importar backups antigos.

### 4.6 Estrutura de diretórios

```
studiplan/
├─ apps/web/
│  ├─ src/modules/  (periods, courses, commitments, availability,
│  │                 tasks, planning, progress, backup)
│  ├─ src/lib/ (db, errors, config)
│  └─ tests/ (e2e)
├─ packages/planner/     # lógica pura + cenários dourados
├─ docs/                 # proposta, ADRs
└─ .github/workflows/    # testes + build do HTML único + release
```

### 4.7 Fluxo

Usuário edita atividade → validação (Zod) → grava no IndexedDB → "gerar plano" lê capacidade + atividades + blocos travados → `planner` → proposta (não persistida) com explicações → usuário aceita → persiste nova versão do plano → backup automático.

### 4.8 Erros, testes e configuração

- **Erros:** esperados (validação, regra) viram erros de domínio com mensagens em pt-BR; inesperados mostram mensagem genérica e orientam a exportar um backup; nada de stack trace na tela. Falha de gravação nunca é silenciosa.
- **Testes:** muitos no planner (unidade + propriedade + dourados) → testes de repositório com IndexedDB falso → poucos E2E (Playwright) dos fluxos críticos: primeira abertura, caso de sobrecarga, replanejamento, exportar/importar backup. Acessibilidade (axe) no CI.
- **Configuração:** `dev` e `build`; sem variáveis secretas (não há back-end). CI no GitHub Actions: lint, tipos, testes, build do HTML único e anexo ao release.

### 4.9 Privacidade

Dados nunca saem do computador: sem contas, sem rede, sem telemetria. Isso elimina quase toda a superfície de segurança de servidor. Cuidados que permanecem: Content Security Policy no HTML, nenhuma dependência que faça chamadas externas, e aviso claro de que o backup JSON contém dados pessoais.

---

## 5. Modelagem de dados (local)

Sem `users`/`user_id`. IDs em UUID. Datas/horas: instantes em UTC (ISO) e recorrências em **hora local** (o fuso é o do computador), para sobreviver a mudanças de horário de verão.

```mermaid
erDiagram
  periods ||--o{ courses : contem
  periods ||--o{ commitments : contem
  courses ||--o{ commitments : "aula (opcional)"
  courses ||--o{ tasks : contem
  tasks ||--o{ estimate_revisions : historico
  plan_versions ||--o{ planned_blocks : agrupa
  tasks ||--o{ planned_blocks : "e planejada em"
  planned_blocks ||--o{ execution_logs : registra
  tasks ||--o{ execution_logs : registra
```

| Tabela | Campos principais |
|---|---|
| `periods` | nome, start_date, end_date, archived_at (CHECK end > start) |
| `courses` | period_id, nome, cor, archived_at (único por período+nome) |
| `commitments` | period_id?, course_id? (aula), kind {class, work, personal, other}, weekday + start/end local **ou** starts_at/ends_at pontual, recurrence_until |
| `availability_rules` | weekday 0–6, start_local_time, end_local_time |
| `availability_exceptions` | date, start/end opcionais, kind {blocked, extra} |
| `tasks` | course_id?, title, kind, due_at, priority 1–3, estimated_minutes > 0, status {todo, in_progress, done, dropped}, completed_at, min/max_block_minutes |
| `estimate_revisions` | task_id, minutes, reason, created_at |
| `plan_versions` | generated_at, window_start/end, input_hash, algorithm_version, summary (déficits, explicações), status {proposed, accepted, rejected} |
| `planned_blocks` | plan_version_id, task_id, starts_at, ends_at, locked, status {planned, done, skipped, moved}, explanation |
| `execution_logs` | planned_block_id?, task_id, actual_minutes, logged_at, note |
| `settings` | teto diário, buffer, horizonte, bloco mín/máx padrão, versão do esquema |

### Restrições e índices

- Intervalos: `ends > starts` validado no domínio e no repositório. **Sem sobreposição de blocos** garantida no domínio e por testes de propriedade (IndexedDB não tem constraints declarativas).
- Chaves estrangeiras garantidas pela camada de repositório (transações do Dexie).
- Índices: `tasks[status+due_at]`, `planned_blocks[starts_at]`, `planned_blocks[task_id]`, `execution_logs[task_id]`, `commitments[weekday]`, `courses[period_id]`.

### Exclusão e atualização

| Ação | Regra |
|---|---|
| Disciplina/período | Arquivar (`archived_at`); exclusão física só sem atividades/execução |
| Atividade com execução | Marcar `dropped`; sem execução, pode excluir |
| Alterar prazo/estimativa | Cria `estimate_revisions`; blocos afetados são invalidados; novo plano propõe diff |
| Plano aceito | Imutável; novas versões substituem, as anteriores ficam no histórico |

### Dados históricos

Histórico é *append-only*; `algorithm_version` explica planos antigos; indicadores derivam de execução registrada, não de campos mutáveis. O backup carrega `schema_version` e há migração entre versões.

### Decisões de modelagem

1. Aula = `commitment` (sem tabela duplicada).
2. Plano ≠ execução (permite medir planejado vs. realizado).
3. Planos versionados (diff, auditoria, estabilidade).
4. Estimativa com histórico (mede H2).
5. Hora local para recorrência (evita erros de horário de verão).

---

## 6. Plano de execução

| Fase | Entrega | Gate |
|---|---|---|
| 0 | Aprovar a v0.2 e fechar as lacunas da seção 0 | Aprovação |
| 1 | ✅ **CONCLUÍDO (2026-11-14): funcionou tudo no Chrome e no Edge, no Windows, via `file://`.** Teste descartável removido. *(escopo original:)* teste de persistência no Windows (HTML único por `file://`, Chrome e Edge: pasta, reautorização, escrita atômica, backups) | Confirma a opção B; se `file://` falhar, o fallback é servir o mesmo HTML pelo GitHub Pages (a API de pasta continua funcionando) |
| 2 | `packages/planner` com TDD (função pura, sem UI) | Cenários dourados verdes |
| 3 | App: períodos, disciplinas, atividades, disponibilidade, plano, replanejamento, progresso, backup | MVP funcional |
| 4 | Uso real pela autora por 2–3 semanas | Critérios da seção 1.3 |
| 5 | Ajustar com dados reais; empacotar release (HTML único + README) e abrir a poucos colegas | Decisão de próximos passos |

---

## 7. Decisões pendentes

1. Aprovar a arquitetura estática com dados em pasta local (seção 4) e os cortes do MVP (seção 2).
2. Autorizar o teste descartável de persistência (fase 1).
3. Responder as lacunas da seção 0 (tempo, critério de sucesso, licença).
4. Ajustar os limiares da seção 1.3.
