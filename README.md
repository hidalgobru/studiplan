# StudiPlan

Planejamento semanal **realista** para estudantes de graduação.

Ferramentas de tarefas mostram *o que* fazer. O StudiPlan responde também: quanto esforço cada atividade exige, quanto tempo você realmente tem, se a semana está sobrecarregada e como reorganizar quando algo não sai como o planejado.

> **Status:** em desenvolvimento. O motor de planejamento está pronto. O app web já guarda os dados numa pasta sua, cadastra a rotina e as atividades, gera o plano de estudo, mostra tudo no Início (dia, semana e mês), registra o que foi estudado, guarda materiais por matéria e exporta e importa os dados. A aba Progresso mostra o estudo da semana, o andamento das atividades e os próximos dias em gráficos.

## Princípios

- **Realismo acima de produtividade:** nunca apresenta como viável um plano que passa da sua disponibilidade. O que não cabe vira *déficit* explícito, com alternativas.
- **Flexibilidade:** atrasos e mudanças são replanejados sem punir; o plano antigo é preservado o máximo possível.
- **Clareza:** cada bloco explica por que foi agendado naquele dia.
- **Autonomia:** o planner sugere; você aceita, edita ou recusa.
- **Privacidade:** tudo roda no seu computador. Sem conta, sem servidor, sem rede.

## O app

Funciona no **Google Chrome** e no **Microsoft Edge** de computador (Windows primeiro). Firefox, Safari e celular não são suportados.

### Abrir

```bash
npm install
npm run dev     # desenvolvimento: abra o endereço mostrado no Chrome ou no Edge
npm run build   # gera apps/web/dist/index.html, um arquivo único que abre com dois cliques
```

### O que dá para fazer

- **Rotina:** período, matérias com horários de aula, compromissos e os horários para estudar (em Configurações, cada parte na sua aba), marcados semana a semana (com setas para ir e voltar) e salvos só naquela semana ou para todas as semanas. **Voltar à rotina** desfaz os ajustes de uma semana.
- **Atividades:** trabalhos, provas, seminários e outros, com prazo e o tempo que você quer separar para estudar, em minutos ou horas. O plano é refeito quando algo muda e quando o app é aberto em um novo dia. O que não cabe aparece como falta de tempo, com alternativas.
- **Semana:** começa na segunda ou no domingo, à sua escolha, em Configurações > Planejamento.
- **Início:** próximos eventos (provas e prazos) e o calendário em Dia, Semana e Mês. Cada bloco tem **Feito** (fica riscado, com Desfazer) e **Não consegui** (vai para o próximo horário livre, com Desfazer por 6 segundos; sem horário antes do prazo, você escolhe outro horário, vê as alternativas ou deixa pendente).
- **Pendências:** blocos de dias anteriores sem marcação aparecem no topo do Início; o plano do novo dia espera as respostas.
- **Alternativas:** quando falta tempo, reduzir a estimativa ou pedir novo prazo podem ser aplicados com um clique.
- **Materiais:** em cada matéria, arquivos e links. Só PDF, imagem, vídeo e áudio abrem no navegador; os outros tipos são baixados.
- **Seus dados:** em Configurações, **Exportar** baixa uma cópia e **Importar** substitui os dados (guardando antes os atuais). O arquivo exportado tem dados pessoais e não inclui os materiais.

### Seus dados

Na primeira vez o app pede uma pasta. Use uma pasta local comum, como `Documentos/StudiPlan`; pastas sincronizadas (OneDrive, Google Drive) podem gerar conflitos.

- `studiplan.json`: os dados. Copie a pasta para levar tudo a outro computador.
- `backups/studiplan-*.json`: o estado encontrado ao abrir e, depois, no máximo uma cópia a cada 10 minutos. Ficam as 20 mais recentes e a última de cada dia por 30 dias.
- `backups/conflito-*.json`, `backups/corrompido-*.json` e `backups/importacao-*.json`: o que o app preservou antes de reler, substituir ou importar. Não são apagados sozinhos.
- `materiais/<matéria>/`: cópias dos arquivos anexados. Não entram nos backups.

O app não sobrescreve um arquivo alterado por fora: ele avisa e oferece recarregar. Se escolheu a pasta errada, use **Trocar de pasta** na barra lateral. Nada é enviado para a internet. A cada nova sessão o navegador pede um clique para liberar a pasta.

## O planner

`packages/planner` é uma biblioteca TypeScript **pura e determinística** (sem I/O, mesma entrada → mesma saída).

```ts
import { plan, DEFAULT_SETTINGS } from '@studiplan/planner';

const resultado = plan({
  today: '2026-11-16',
  nowMinute: 0,
  days: [{ date: '2026-11-16', windows: [{ start: 480, end: 600 }] }], // 08:00–10:00
  tasks: [
    { id: 'a', title: 'Seminário', dueDate: '2026-11-18', dueMinute: 1440, priority: 2,
      remainingMinutes: 180, minBlock: 30, maxBlock: 120 },
  ],
  locked: [],
  settings: { ...DEFAULT_SETTINGS, bufferRatio: 0 },
});

resultado.blocks;       // blocos de estudo, cada um com `explanation` em pt-BR
resultado.deficits;     // o que não cabe, e por quê
resultado.alternatives; // liberar tempo, reduzir escopo, novo prazo, entrega parcial
resultado.summary;      // ex.: "Faltam 3 h para cumprir os prazos. ..."
```

Para replanejar, passe `previous: resultado.blocks`: o resultado traz `diff` (`kept`, `added`, `removed`) e preserva o que ainda é válido.

Outras funções públicas:

- `expandAvailability`: transforma a grade semanal, os compromissos e os dias atípicos nas janelas livres de cada dia (a entrada `days` do `plan`).
- `marginMinutes` (na atividade): folga preferida antes do prazo; blocos que caem nela vêm marcados com `noMargin`. Nunca gera déficit.
- `relocateBlocks`: leva blocos para o próximo horário livre antes do prazo; o que não couber volta em `failed`.

Contrato completo dos tipos: [`packages/planner/src/types.ts`](packages/planner/src/types.ts).

## Desenvolvimento

Requer Node.js 22.13 ou superior.

```bash
npm install
npm test            # testes (unidade, cenários dourados, propriedades)
npm run typecheck
```

Os testes de propriedade usam semente fixa. Para explorar outros casos: `FC_SEED=123 FC_RUNS=2000 npm test`.

### Conferência manual

O seletor de pasta não pode ser automatizado. Em cada navegador (Chrome e Edge), depois de `npm run build`, abra `apps/web/dist/index.html` com dois cliques:

1. Escolha uma pasta vazia. O arquivo `studiplan.json` deve aparecer nela.
2. Antes de preencher o período, abra `studiplan.json` no Bloco de Notas, troque `240` por `200` e salve.
3. Volte ao app, preencha o período e salve. Deve aparecer o aviso de arquivo alterado.
4. Clique em **Recarregar do arquivo**: o período volta a ser pedido e há um `conflito-*.json` em `backups/`.
5. Salve o período, pule os passos seguintes se quiser. Deve aparecer "Salvo" e uma cópia `studiplan-*.json` em `backups/`.
6. Abra o mesmo arquivo numa segunda aba: ela deve avisar que o app já está aberto.
7. Feche tudo, reabra e continue com um clique.
8. Cadastre uma atividade e confira o plano em **Atividades**.
9. Em uma matéria, anexe um PDF, uma imagem e um vídeo e abra cada um; anexe um .docx e baixe.
10. Em Configurações, exporte, mude algo, importe o arquivo e confira que voltou.
11. No Início, marque um bloco como feito e desfaça; use **Não consegui** e desfaça; troque entre Dia, Semana e Mês.
12. Em Configurações, abra a aba **Horários para estudar**, marque um horário clicando e outro arrastando; salve só nesta semana, avance uma semana e confira; use **Voltar à rotina**.
13. Em Progresso, confira os quatro quadros, passe o mouse numa coluna, abra **Ver em tabela** e estreite a janela.
14. Com F12, confira que o console não mostra erros.

## Estrutura

```
apps/web/           interface web (React) e gravação dos dados
packages/planner/   motor de planejamento (função pura)
docs/               proposta do produto
```

## Documentação

- [Proposta do produto e arquitetura](docs/proposta-studiplan.md): problema, escopo do MVP, algoritmo, arquitetura e modelo de dados.

## Próximos passos

Publicação do arquivo único.

## Licença

[MIT](LICENSE)
