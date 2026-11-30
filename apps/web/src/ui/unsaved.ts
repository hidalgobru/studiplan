// Registro de "há um formulário com algo digitado e não salvo", para perguntar antes de descartar.
import { createContext, useContext, useEffect } from 'react';

/** Um item por formulário sujo. */
export type UnsavedForms = Set<object>;

export const UnsavedContext = createContext<UnsavedForms | null>(null);

export const useUnsavedForms = (): UnsavedForms | null => useContext(UnsavedContext);

/** O formulário chama isto a cada desenho, dizendo se tem alterações. */
export function useUnsaved(dirty: boolean): void {
  const forms = useUnsavedForms();
  useEffect(() => {
    if (!dirty || !forms) return;
    const mine = {};
    forms.add(mine);
    return () => void forms.delete(mine);
  }, [dirty, forms]);
}
