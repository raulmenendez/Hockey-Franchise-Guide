import { type CSSProperties, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

/** The start screen: your save in large and the rest as tiles with a drawing. The texts come from outside. */

export interface CoverAction {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /** It erases something: red under the pointer. */
  danger?: boolean;
}
interface Base {
  title: string;
  from: string;
  to: string;
  art: ReactNode;
  /** Mark on top, such as «In progress». */
  pill?: string;
  /** What the whole card does, for screen readers. */
  label: string;
  onOpen: () => void;
  actions: CoverAction[];
}

const colors = (from: string, to: string) => ({ '--a': from, '--b': to }) as CSSProperties;

const Actions = ({ items }: { items: CoverAction[] }) => (
  <div className="cv-acts">
    {items.map((a) => (
      <button key={a.label} type="button" className={a.danger ? 'danger' : undefined} aria-label={a.label} title={a.label} onClick={a.onClick}>
        {a.icon}
      </button>
    ))}
  </div>
);

/** The save being played: what it is, how it goes and the button to go on. */
export const CoverHero = ({ title, sub, from, to, art, pill, label, onOpen, actions, facts, go }: Base & { sub?: string; facts: { value: string; label: string }[]; go: string }) => (
  <section className="cv-card cv-hero" style={colors(from, to)}>
    {art}
    <button type="button" className="cv-open" aria-label={label} onClick={onOpen} />
    <div className="cv-tx">
      {pill && <span className={`cv-pill ${facts.length ? 'on' : ''}`}>{pill}</span>}
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
      {facts.length > 0 && (
        <dl>
          {facts.map((f) => (
            <div key={f.label}>
              <dd>{f.value}</dd>
              <dt>{f.label}</dt>
            </div>
          ))}
        </dl>
      )}
      <span className="cv-go" aria-hidden="true">
        {go}
        <ArrowRight size={20} strokeWidth={2.5} />
      </span>
    </div>
    <Actions items={actions} />
  </section>
);

/** Another one to choose, with its drawing. Each part of `sub` stays in one line. */
export const CoverTile = ({ title, sub, from, to, art, pill, label, onOpen, actions }: Base & { sub: string[] }) => (
  <li className="cv-card cv-tile" style={colors(from, to)}>
    {art}
    <button type="button" className="cv-open" aria-label={label} onClick={onOpen} />
    <div className="cv-tx">
      {pill && <span className="cv-pill on">{pill}</span>}
      <div className="cv-foot">
        <h3>{title}</h3>
        <p>
          {sub.map((s, i) => (
            <span key={s}>{i > 0 && ' · '}<span>{s}</span></span>
          ))}
        </p>
      </div>
    </div>
    <Actions items={actions} />
  </li>
);

export const CoverTiles = ({ children }: { children: ReactNode }) => <ul className="cv-tiles">{children}</ul>;
