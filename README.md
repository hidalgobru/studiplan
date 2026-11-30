# StudiPlan

Planejamento semanal **realista** para estudantes de graduação.

Ferramentas de tarefas mostram *o que* fazer. O StudiPlan responde também: quanto esforço cada atividade exige, quanto tempo você realmente tem, se a semana está sobrecarregada e como reorganizar quando algo não sai como o planejado.

> **Status:** em desenvolvimento. O motor de planejamento (`packages/planner`) está pronto e testado. A interface web ainda não existe.

## Princípios

- **Realismo acima de produtividade:** nunca apresenta como viável um plano que passa da sua disponibilidade. O que não cabe vira *déficit* explícito, com alternativas.
- **Flexibilidade:** atrasos e mudanças são replanejados sem punir; o plano antigo é preservado o máximo possível.
- **Clareza:** cada bloco explica por que foi agendado naquele dia.
- **Autonomia:** o planner sugere; você aceita, edita ou recusa.
- **Privacidade:** tudo roda no seu computador. Sem conta, sem servidor, sem rede.

## O que já funciona: o planner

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

Requer Node.js 20 ou superior.

```bash
npm install
npm test            # testes (unidade, cenários dourados, propriedades)
npm run typecheck
```

Os testes de propriedade usam semente fixa. Para explorar outros casos: `FC_SEED=123 FC_RUNS=2000 npm test`.

## Estrutura

```
packages/planner/   motor de planejamento (função pura)
docs/               proposta do produto e planos de implementação
```

## Documentação

- [Proposta do produto e arquitetura](docs/proposta-studiplan.md): problema, escopo do MVP, algoritmo, arquitetura e modelo de dados.
- [Plano do planner](docs/superpowers/plans/2026-11-14-planner.md)

## Próximos passos

Interface web (HTML único, dados em pasta local via File System Access API, Chrome/Edge), persistência com backup e empacotamento para distribuição.

## Licença

[MIT](LICENSE)
