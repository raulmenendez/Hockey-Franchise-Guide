import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { t } from '../i18n';
import type { GameStory, TeamStory } from '../gameStory';
import { won } from '../schedule';
import TeamBadge from './TeamBadge';

function Side({ story }: { story: TeamStory }) {
  return (
    <div className="nw-team">
      <div className="nw-head"><TeamBadge team={story.team} size="sm" /><h4>{story.title}</h4></div>
      {story.last.length > 0 && (
        <div className="nw-last">
          <span>{story.real ? t('Últimos {n} en la vida real', { n: story.last.length }) : t('Últimos {n}', { n: story.last.length })}</span>
          {story.last.map((r, i) => {
            const [cls, letter, name] = won(r) ? ['w', t('G'), t('Victoria')] : r[2] ? ['o', t('PP'), t('Derrota en la prórroga')] : ['l', t('P'), t('Derrota')];
            return <i key={i} className={cls} title={`${name} ${r[0]}-${r[1]}`}><span aria-hidden>{letter}</span><span className="sr-only">{name}</span></i>;
          })}
        </div>
      )}
      {story.text && <p>{story.text}</p>}
    </div>
  );
}

const FOLD_KEY = 'hfg-story-folded';
const readFolded = () => { try { return localStorage.getItem(FOLD_KEY) === '1'; } catch { return false; } };

/** The preview of a game as news: an opening and how each team comes into it, yours first. It stays folded on this device if you fold it. */
export default function GameStoryCard({ story }: { story: GameStory }) {
  const [folded, setFolded] = useState(readFolded);
  const toggle = () => {
    setFolded(!folded);
    try { localStorage.setItem(FOLD_KEY, folded ? '0' : '1'); } catch { /* storage full: it folds for now */ }
  };
  return (
    <section className={`card nw-card ${folded ? 'folded' : ''}`} aria-label={t('La previa')}>
      <button type="button" className="nw-fold" onClick={toggle} aria-expanded={!folded}>
        <span className="sectiontitle">{t('La previa')}</span>
        <small>{folded ? t('Desplegar') : t('Plegar')}</small><ChevronDown size={18} aria-hidden />
      </button>
      {!folded && <>
        <p className="nw-lead">{story.lead}</p>
        <div className="nw-teams"><Side story={story.me} /><Side story={story.rival} /></div>
        {story.missing && <p className="small-print muted">{t('Con fotos de la clasificación y de los resultados de la liga, la previa cuenta mejor cómo va el rival en tu partida.')}</p>}
      </>}
    </section>
  );
}
