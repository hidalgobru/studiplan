// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, parseData, serializeData, type AppData } from '../src/data/schema';
import {
  describeCommitment, describeWeekdays, otherCommitments, removeCommitment, saveCommitment, validateCommitment, type CommitmentInput,
} from '../src/domain/commitments';

const today = '2026-11-30';
const weekly: CommitmentInput = { title: ' Estágio ', repeat: 'weekly', weekdays: [3, 1], date: '2026-12-15', until: '', start: '18:00', end: '22:00' };
const once: CommitmentInput = { title: 'Consulta', repeat: 'once', weekdays: [1], date: '2026-12-15', until: '2026-12-20', start: '14:00', end: '15:00' };
const newId = () => 'c1';
const valid = (data: AppData) => expect(parseData(serializeData(data)).kind).toBe('ok');

describe('compromissos', () => {
  it('dias na ordem da semana escolhida', () => {
    expect(describeWeekdays([0, 3])).toBe('Qua, Dom');
    expect(describeWeekdays([0, 3], 0)).toBe('Dom, Qua');
  });
  it('semanal grava os dias e omite os campos vazios', () => {
    const data = saveCommitment(emptyData(), weekly, null, newId);
    expect(data.commitments).toStrictEqual([{ id: 'c1', title: 'Estágio', kind: 'other', weekdays: [1, 3], start: 1080, end: 1320 }]);
    valid(data);
  });
  it('pontual grava só a data', () => {
    const data = saveCommitment(emptyData(), once, null, newId);
    expect(data.commitments).toStrictEqual([{ id: 'c1', title: 'Consulta', kind: 'other', date: '2026-12-15', start: 840, end: 900 }]);
    valid(data);
  });
  it('editar mantém o id; remover apaga', () => {
    let data = saveCommitment(emptyData(), weekly, null, newId);
    data = saveCommitment(data, { ...once, title: 'Dentista' }, 'c1', () => 'outro');
    expect(data.commitments).toEqual([expect.objectContaining({ id: 'c1', title: 'Dentista' })]);
    expect(removeCommitment(data, 'c1').commitments).toEqual([]);
  });
  it('lista só os compromissos (sem aulas), por título', () => {
    const data = {
      ...emptyData(),
      commitments: [
        { id: '1', title: 'Trabalho', kind: 'other' as const, start: 0, end: 60, weekdays: [1] },
        { id: '2', title: 'Cálculo', kind: 'class' as const, start: 0, end: 60, weekdays: [1] },
        { id: '3', title: 'Academia', kind: 'other' as const, start: 0, end: 60, weekdays: [1] },
      ],
    };
    expect(otherCommitments(data).map((c) => c.title)).toEqual(['Academia', 'Trabalho']);
  });
  it('valida os campos', () => {
    expect(validateCommitment(weekly, today)).toEqual({});
    expect(validateCommitment(once, today)).toEqual({});
    expect(validateCommitment({ ...weekly, title: ' ', weekdays: [] }, today)).toEqual({
      title: 'Dê um nome ao compromisso.',
      weekdays: 'Marque ao menos um dia.',
    });
    expect(validateCommitment({ ...once, date: '' }, today)).toEqual({ date: 'Informe a data.' });
    expect(validateCommitment({ ...weekly, until: '2026-11-29' }, today)).toEqual({ until: 'A data final já passou.' });
    expect(validateCommitment({ ...weekly, start: '10:00', end: '09:00' }, today)).toEqual({ end: 'O fim precisa ser depois do início.' });
  });
  it('descreve em uma linha', () => {
    const w = saveCommitment(emptyData(), { ...weekly, until: '2026-12-20' }, null, newId).commitments[0]!;
    const o = saveCommitment(emptyData(), once, null, newId).commitments[0]!;
    expect(describeCommitment(w)).toBe('Seg, Qua · 18:00–22:00 · até 20/12');
    expect(describeCommitment(o)).toBe('15/12/2026 · 14:00–15:00');
  });
});
