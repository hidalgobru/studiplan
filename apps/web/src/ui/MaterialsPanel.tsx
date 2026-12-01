// Materiais de uma matéria: arquivos (copiados para a pasta de dados) e links.
import { useId, useState, type FormEvent } from 'react';
import type { Material } from '../data/schema';
import { addMaterial, attachFile, isWebAddress, LARGE_FILE, opensInBrowser, removeMaterial, validateLink } from '../domain/materials';
import type { DataStore } from '../storage/dataStore';
import { saveAs } from './download';
import { ConfirmRemove, TextField } from './fields';
import { useUnsaved } from './unsaved';
import { useData } from './useData';

type FileMaterial = Extract<Material, { kind: 'file' }>;

export function MaterialsPanel({ store, courseId, onClose }: { store: DataStore; courseId: string; onClose(): void }) {
  const data = useData(store);
  const course = data.courses.find((c) => c.id === courseId);
  const [copying, setCopying] = useState(false);
  /** Arquivos grandes esperando a pessoa decidir. */
  const [large, setLarge] = useState<File[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [errors, setErrors] = useState<{ title?: string; url?: string }>({});
  const inputId = useId();
  useUnsaved(copying || large.length > 0 || title !== '' || url !== '');
  if (!course) return null;

  const report = (message: string) => setProblems((list) => [...list, message]);

  async function copy(files: File[]) {
    setCopying(true);
    for (const file of files) {
      try {
        const material = await attachFile(store.folder, store.data, courseId, file, () => crypto.randomUUID());
        store.update((d) => addMaterial(d, courseId, material));
      } catch {
        report(`Não consegui copiar "${file.name}". Confira se a pasta está acessível.`);
      }
    }
    setCopying(false);
  }

  function choose(files: File[]) {
    setProblems([]);
    setLarge(files.filter((f) => f.size > LARGE_FILE));
    void copy(files.filter((f) => f.size <= LARGE_FILE));
  }

  async function openFile(material: FileMaterial) {
    setProblems([]);
    try {
      const content = await store.folder.readFile(material.path);
      if (!content) return report('Não encontrei este arquivo na pasta.');
      const type = opensInBrowser(material.path);
      if (type) {
        // O tipo vem da nossa lista, nunca do arquivo: o navegador não o interpreta como página.
        const address = URL.createObjectURL(new Blob([content], { type }));
        if (window.open(address, '_blank')) return;
      }
      saveAs(new Blob([content], { type: 'application/octet-stream' }), material.name);
    } catch {
      report('Não consegui abrir o arquivo. Confira se a pasta está acessível.');
    }
  }

  async function remove(material: Material) {
    setProblems([]);
    store.update((d) => removeMaterial(d, courseId, material.id));
    // Um arquivo de dados importado ou editado à mão não pode fazer o app apagar outra coisa da pasta.
    if (material.kind !== 'file' || !material.path.startsWith('materiais/')) return;
    // Só apaga a cópia depois que os dados sem ela estiverem gravados, e se mais ninguém a usar.
    await store.flush();
    const used = store.data.courses.some((c) => c.materials.some((m) => m.kind === 'file' && m.path === material.path));
    if (store.status.kind !== 'saved' || used) return;
    try {
      await store.folder.remove(material.path);
    } catch (error) {
      if ((error as { name?: string }).name !== 'NotFoundError') report(`Não consegui apagar a cópia de "${material.name}" na pasta.`);
    }
  }

  function addLink(event: FormEvent) {
    event.preventDefault();
    const found = validateLink(title, url);
    setErrors(found);
    if (Object.keys(found).length) return;
    store.update((d) =>
      addMaterial(d, courseId, { kind: 'link', id: crypto.randomUUID(), title: title.trim(), url: url.trim() }),
    );
    setTitle('');
    setUrl('');
  }

  return (
    <section>
      <button type="button" className="button secondary" onClick={onClose}>
        Voltar às matérias
      </button>
      <h3>Materiais de {course.name}</h3>

      <div className="field">
        <label htmlFor={inputId}>Anexar arquivo</label>
        <input
          id={inputId}
          type="file"
          multiple
          disabled={copying || large.length > 0}
          onChange={(e) => {
            choose([...(e.target.files ?? [])]);
            e.target.value = ''; // permite escolher o mesmo arquivo de novo
          }}
        />
        <p className="muted">O arquivo é copiado para a sua pasta de dados.</p>
      </div>
      {copying && <p role="status">Copiando…</p>}
      {large.length > 0 && (
        <div role="alert" className="card unsaved">
          <span>
            {large.map((f) => `"${f.name}" tem ${Math.round(f.size / 1024 / 1024)} MB`).join('; ')}. Copiar pode demorar e
            ocupar espaço.
          </span>
          <button
            type="button"
            className="button"
            // Uma leva por vez: senão o fim da primeira apagaria o "Copiando…" da segunda.
            disabled={copying}
            onClick={() => {
              setLarge([]);
              void copy(large);
            }}
          >
            Copiar mesmo assim
          </button>
          <button type="button" className="button secondary" onClick={() => setLarge([])}>
            Não copiar
          </button>
        </div>
      )}
      {problems.map((problem, i) => (
        <p key={i} role="alert" className="field-error">
          {problem}
        </p>
      ))}

      <form noValidate onSubmit={addLink} className="card">
        <TextField label="Nome do link" value={title} error={errors.title} onChange={(e) => setTitle(e.target.value)} />
        <TextField label="Endereço" type="url" value={url} error={errors.url} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="button secondary">
          Adicionar link
        </button>
      </form>

      {course.materials.length === 0 && <p>Nenhum material ainda.</p>}
      <ul className="list">
        {course.materials.map((material) => {
          const name = material.kind === 'file' ? material.name : material.title;
          return (
            <li key={material.id} className="card">
              <div>
                {material.kind === 'link' && isWebAddress(material.url) ? (
                  <a href={material.url} target="_blank" rel="noopener noreferrer">
                    {material.title}
                  </a>
                ) : (
                  <strong>{name}</strong>
                )}
                {material.kind === 'link' && <div className="muted">{material.url}</div>}
              </div>
              <div className="actions">
                {material.kind === 'file' && (
                  <button
                    type="button"
                    className="button"
                    aria-label={`${opensInBrowser(material.path) ? 'Abrir' : 'Baixar'} ${name}`}
                    onClick={() => void openFile(material)}
                  >
                    {opensInBrowser(material.path) ? 'Abrir' : 'Baixar'}
                  </button>
                )}
                <ConfirmRemove
                  what={name}
                  note={material.kind === 'file' ? 'Remover também apaga a cópia na pasta.' : undefined}
                  onConfirm={() => void remove(material)}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
