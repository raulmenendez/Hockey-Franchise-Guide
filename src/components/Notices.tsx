import { useEffect } from 'react';
import { t } from '../i18n';
import { clearNotice, useNotice } from '../notices';
import type { Franchise } from '../types';

/** Shows the last notice for a few seconds, above the bottom bar: «Hecho · Rantanen → Stars · Deshacer». */
export default function Notices({ franchise, onChange }: { franchise: Franchise; onChange: (f: Franchise) => void }) {
  const notice = useNotice();
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(clearNotice, notice.undo ? 5000 : 3200);
    return () => window.clearTimeout(id);
  }, [notice]);
  useEffect(() => clearNotice, []); // its undo is for this save only
  if (!notice) return null;
  const { undo } = notice;
  return (
    <div className="notice" role="status">
      <span>{notice.text}{notice.detail && <> · <i>{notice.detail}</i></>}</span>
      {undo && <button onClick={() => { onChange(undo(franchise)); clearNotice(); }}>{t('Deshacer')}</button>}
    </div>
  );
}
