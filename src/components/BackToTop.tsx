import { ArrowUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { t } from '../i18n';

/** Floating button of the long lists, as in the basketball app: it appears after about two screens. */
export default function BackToTop() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > window.innerHeight * 2);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!visible) return null;
  return <button className="backtotop" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label={t('Volver arriba')} title={t('Volver arriba')}><ArrowUp size={20} aria-hidden /></button>;
}
