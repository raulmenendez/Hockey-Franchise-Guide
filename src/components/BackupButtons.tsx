import { Download, Upload } from 'lucide-react';
import { t } from '../i18n';
import { notify } from '../notices';
import { downloadJson } from '../storage';
import type { Franchise } from '../types';
import { Ic } from './Icon';

/** Copy of the save to a file and back. */
export default function BackupButtons({ franchise, onChange, onDone, className = 'mn-two', button = '' }: {
  franchise: Franchise; onChange: (f: Franchise) => void; onDone?: () => void; className?: string; /** Look of each button */ button?: string;
}) {
  const restore = async (file: File) => {
    let data: Franchise;
    try {
      data = JSON.parse(await file.text()) as Franchise;
      if (!Array.isArray(data.players)) throw new Error();
    } catch {
      notify(t('Ese archivo no es una copia válida de la app.'));
      return;
    }
    if (!window.confirm(t('Esto reemplaza los datos actuales por la copia de "{name}" ({n} jugadores). ¿Seguir?', { name: data.name, n: data.players.length }))) return;
    onChange({ ...data, id: franchise.id });
    notify(t('Copia restaurada.'));
    onDone?.();
  };
  return (
    <div className={className}>
      <button className={button} onClick={() => { downloadJson(`${franchise.team}-${franchise.season}.json`.replace(/\s+/g, '_'), franchise); notify(t('Copia exportada.')); }}><Ic as={Download} />{t('Exportar')}</button>
      <label className={button || 'filebtn'}><Ic as={Upload} />{t('Restaurar')}<input type="file" accept=".json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f); }} /></label>
    </div>
  );
}
