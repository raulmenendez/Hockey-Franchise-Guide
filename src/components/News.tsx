import { ArrowLeftRight, ChevronRight, Flame, PenLine, Trophy, UserMinus, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { t } from '../i18n';

interface Counts { trades: number; signings: number; retirements: number; rumors: number; results: number }
interface Props extends Counts {
  saveId: string;
  onOpen: (what: keyof Counts) => void;
}

const ROWS: { id: keyof Counts; icon: LucideIcon; one: string; many: string; action: string }[] = [
  { id: 'trades', icon: ArrowLeftRight, one: '1 traspaso real ya hecho, pendiente en tu partida', many: '{n} traspasos reales ya hechos, pendientes en tu partida', action: 'Hacerlos' },
  { id: 'signings', icon: PenLine, one: '1 fichaje o despido real, pendiente en tu partida', many: '{n} fichajes o despidos reales, pendientes en tu partida', action: 'Hacerlos' },
  { id: 'retirements', icon: UserMinus, one: '1 retirada real, pendiente en tu partida', many: '{n} retiradas reales, pendientes en tu partida', action: 'Hacerlas' },
  { id: 'rumors', icon: Flame, one: '1 rumor de mercado nuevo', many: '{n} rumores de mercado nuevos', action: 'Leer' },
  { id: 'results', icon: Trophy, one: '1 resultado real nuevo', many: '{n} resultados reales nuevos', action: 'Ver' },
];

/**
 * What changed in the real league, on top of every section, as in the basketball app. Closing it or
 * following one of its links hides it for this visit, until a count goes up.
 */
export default function News({ saveId, onOpen, ...now }: Props) {
  const key = `hfg-news-dismissed:${saveId}`;
  const [dismissed, setDismissed] = useState<Counts | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(key) ?? 'null') as Counts | null; } catch { return null; }
  });
  const rows = ROWS.filter((r) => now[r.id] > 0);
  if (!rows.length || (dismissed && rows.every((r) => now[r.id] <= (dismissed[r.id] ?? 0)))) return null;
  const dismiss = () => {
    // Only the rows on screen: the others may be left out in this section and come back in another.
    const next = { ...now, ...dismissed, ...Object.fromEntries(rows.map((r) => [r.id, now[r.id]])) };
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
    setDismissed(next);
  };
  return (
    <section className="news" aria-label={t('Novedades de la liga real')}>
      <div className="news-head">
        <h2>{t('Novedades de la liga real')}</h2>
        <button onClick={dismiss} aria-label={t('Cerrar')}><X size={16} aria-hidden /></button>
      </div>
      {rows.map(({ id, icon: Icon, one, many, action }) => (
        <button key={id} className={`news-row ${id}`} onClick={() => { dismiss(); onOpen(id); }}>
          <Icon size={16} aria-hidden />
          <span>{now[id] === 1 ? t(one) : t(many, { n: now[id] })}</span>
          <b>{t(action)}<ChevronRight size={14} aria-hidden /></b>
        </button>
      ))}
    </section>
  );
}
