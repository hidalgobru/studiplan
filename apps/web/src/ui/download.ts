import { serializeData, type AppData } from '../data/schema';
import { todayOf } from '../domain/clock';

export const downloadData = (data: AppData): void =>
  saveAs(new Blob([serializeData(data)], { type: 'application/json' }), `studiplan-${todayOf(new Date())}.json`);

/** Entrega um arquivo para a pessoa salvar (vai para a pasta de downloads do navegador). */
export function saveAs(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Tempo para o navegador começar a baixar antes de soltar a memória.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
