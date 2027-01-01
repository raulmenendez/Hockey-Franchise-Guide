import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Heading of every section, as in the basketball app: small line, title and what it is for (hidden on phones when `brief`). */
export default function PageHead({ icon: Icon, eyebrow, title, team, text, brief, children }: {
  icon?: LucideIcon; eyebrow?: string; title: string;
  /** Team the section is filtered by, after the title */
  team?: string;
  text?: ReactNode; brief?: boolean; children?: ReactNode;
}) {
  return (
    <header className="ph">
      <div>
        {eyebrow && <small className="ph-eyebrow">{Icon && <Icon size={14} aria-hidden />}{eyebrow}</small>}
        <h1 className="ui-title">{title}{team && <span> · {team}</span>}</h1>
        {text && <p className={brief ? 'ph-brief' : undefined}>{text}</p>}
      </div>
      {children}
    </header>
  );
}
