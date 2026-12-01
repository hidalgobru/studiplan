// Materiais de estudo de uma matéria: arquivos copiados para a pasta de dados e links.
import type { AppData, Material } from '../data/schema';
import type { Folder } from '../storage/folder';

export const LARGE_FILE = 100 * 1024 * 1024;
const MAX_NAME = 120;

/** "nome.ext" em duas partes; a extensão inclui o ponto. */
function splitName(name: string): [string, string] {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
}

/** Um nome que o Windows aceita como arquivo ou pasta. */
export function safeName(name: string): string {
  const clean = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .trim()
    .replace(/[. ]+$/, '');
  if (!clean) return 'arquivo';
  const [base, extension] = splitName(clean);
  const end = extension.slice(0, 20);
  const short = `${base.slice(0, MAX_NAME - end.length)}${end}`.replace(/[. ]+$/, '');
  // Nomes de dispositivo do Windows não podem ser usados, nem com extensão.
  return short.replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i, '$1_');
}

/** Copia o arquivo para materiais/<matéria>/ sem nunca sobrescrever e devolve o registro a guardar. */
export async function attachFile(
  folder: Folder,
  data: AppData,
  courseId: string,
  file: File,
  newId: () => string,
): Promise<Material> {
  const dir = `materiais/${safeName(data.courses.find((c) => c.id === courseId)?.name ?? '')}`;
  // O Windows não distingue maiúsculas de minúsculas.
  const taken = new Set((await folder.list(dir)).map((n) => n.toLocaleLowerCase('pt-BR')));
  const wanted = safeName(file.name);
  const [base, extension] = splitName(wanted);
  let name = wanted;
  for (let n = 2; taken.has(name.toLocaleLowerCase('pt-BR')); n++) name = `${base} (${n})${extension}`;
  const path = `${dir}/${name}`;
  await folder.writeFile(path, file);
  return { kind: 'file', id: newId(), name, path };
}

const changeMaterials = (data: AppData, courseId: string, change: (materials: Material[]) => Material[]): AppData => ({
  ...data,
  courses: data.courses.map((c) => (c.id === courseId ? { ...c, materials: change(c.materials) } : c)),
});

export const addMaterial = (data: AppData, courseId: string, material: Material): AppData =>
  changeMaterials(data, courseId, (list) => [...list, material]);

export const removeMaterial = (data: AppData, courseId: string, materialId: string): AppData =>
  changeMaterials(data, courseId, (list) => list.filter((m) => m.id !== materialId));

/** Só endereços de site: um "javascript:" rodaria código dentro do app. */
export const isWebAddress = (url: string): boolean => /^https?:\/\/\S+$/i.test(url.trim()) && URL.canParse(url.trim());

export function validateLink(title: string, url: string): { title?: string; url?: string } {
  return {
    ...(title.trim() ? {} : { title: 'Dê um nome ao link.' }),
    ...(isWebAddress(url) ? {} : { url: 'Use um endereço que comece com http:// ou https://.' }),
  };
}

/** Tipos que o navegador só mostra ou toca. HTML e SVG ficam de fora: abertos aqui, leriam os dados do app. */
const VIEWABLE = new Map([
  ['pdf', 'application/pdf'],
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['gif', 'image/gif'],
  ['webp', 'image/webp'],
  ['mp4', 'video/mp4'],
  ['webm', 'video/webm'],
  ['mp3', 'audio/mpeg'],
  ['wav', 'audio/wav'],
  ['ogg', 'audio/ogg'],
  ['m4a', 'audio/mp4'],
]);

export function opensInBrowser(name: string): string | null {
  const [, extension] = splitName(name);
  return VIEWABLE.get(extension.slice(1).toLowerCase()) ?? null;
}
