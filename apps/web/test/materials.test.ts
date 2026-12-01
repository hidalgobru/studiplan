// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, parseData, serializeData, type AppData } from '../src/data/schema';
import { removeCourse } from '../src/domain/courses';
import { addMaterial, attachFile, opensInBrowser, removeMaterial, safeName, validateLink } from '../src/domain/materials';
import { MemoryFolder } from '../src/storage/folder';

const ids = () => {
  let n = 0;
  return () => `m${++n}`;
};
const data: AppData = {
  ...emptyData(),
  courses: [{ id: 'c', periodId: null, name: 'Cálculo: I', color: '#5b3cc4', professor: '', materials: [], archivedAt: null }],
};
const file = (name: string, content: string) => new File([content], name);

describe('nomes de arquivo', () => {
  it.each([
    ['a:b?.pdf', 'ab.pdf'],
    ['x\\y/z*"<>|\u0001.txt', 'xyz.txt'],
    ['..', 'arquivo'],
    ['', 'arquivo'],
    ['nota. ', 'nota'],
    ['CON.txt', 'CON_.txt'],
    ['com1', 'com1_'],
    ['Aula 3.pdf', 'Aula 3.pdf'],
  ])('%j vira %j', (from, to) => {
    expect(safeName(from)).toBe(to);
  });
  it('nomes enormes são encurtados sem perder a extensão', () => {
    const short = safeName(`${'a'.repeat(300)}.pdf`);
    expect(short.length).toBeLessThanOrEqual(120);
    expect(short.endsWith('.pdf')).toBe(true);
  });
});

describe('materiais', () => {
  it('dois arquivos com o mesmo nome não se sobrescrevem', async () => {
    const folder = new MemoryFolder();
    const newId = ids();
    const first = await attachFile(folder, data, 'c', file('lista.pdf', 'um'), newId);
    const second = await attachFile(folder, data, 'c', file('Lista.pdf', 'dois'), newId);
    expect(first).toEqual({ kind: 'file', id: 'm1', name: 'lista.pdf', path: 'materiais/Cálculo I/lista.pdf' });
    expect(second).toMatchObject({ name: 'Lista (2).pdf', path: 'materiais/Cálculo I/Lista (2).pdf' });
    expect(await (await folder.readFile('materiais/Cálculo I/lista.pdf'))!.text()).toBe('um');
    expect(await (await folder.readFile('materiais/Cálculo I/Lista (2).pdf'))!.text()).toBe('dois');
  });
  it('só abre no navegador o que não pode agir dentro do app', () => {
    expect(['a.pdf', 'a.PNG', 'a.jpg', 'a.mp4', 'a.mp3'].map(opensInBrowser)).toEqual([
      'application/pdf', 'image/png', 'image/jpeg', 'video/mp4', 'audio/mpeg',
    ]);
    expect(['a.html', 'a.htm', 'a.svg', 'a.docx', 'pdf', 'a.constructor'].map(opensInBrowser)).toEqual([
      null, null, null, null, null, null,
    ]);
  });
  it('link precisa de nome e de endereço http', () => {
    expect(validateLink('Site', 'https://exemplo.org/a')).toEqual({});
    expect(validateLink('Site', ' http://exemplo.org ')).toEqual({});
    expect(validateLink(' ', 'https://exemplo.org').title).toBe('Dê um nome ao link.');
    for (const url of ['javascript:alert(1)', 'file:///c:/x', 'exemplo', '']) {
      expect(validateLink('Site', url).url).toBe('Use um endereço que comece com http:// ou https://.');
    }
  });
  it('adicionar, remover e arquivar a matéria que tem material', () => {
    const added = addMaterial(data, 'c', { kind: 'link', id: 'l', title: 'Site', url: 'https://exemplo.org' });
    expect(added.courses[0]!.materials).toHaveLength(1);
    expect(parseData(serializeData(added)).kind).toBe('ok');
    expect(removeMaterial(added, 'c', 'l').courses[0]!.materials).toEqual([]);
    expect(removeCourse(added, 'c', new Date()).courses[0]!.archivedAt).not.toBeNull();
    expect(removeCourse(data, 'c', new Date()).courses).toEqual([]);
  });
});
