import { Moon, Sun } from 'lucide-react';
import { Ic } from './Icon';
import { TEXT_SIZES, t, usePrefs } from '../i18n';

const SIZE_LABEL = { normal: 'A', large: 'A+', xlarge: 'A++' };

/** Language, text size and theme rows of the menu. */
export default function Preferences() {
  const { lang, setLang, theme, setTheme, textSize, setTextSize } = usePrefs();
  return (
    <>
      <div className="prefrow">
        <span>{t('Idioma')}</span>
        <div className="segmented small" role="group" aria-label={t('Idioma')}>
          <button className={lang === 'es' ? 'on' : ''} onClick={() => setLang('es')} aria-pressed={lang === 'es'} title="Español">ES</button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')} aria-pressed={lang === 'en'} title="English">EN</button>
        </div>
      </div>
      <div className="prefrow">
        <span>{t('Letra')}</span>
        <div className="segmented small" role="group" aria-label={t('Tamaño de letra')}>
          {TEXT_SIZES.map((s) => <button key={s} className={textSize === s ? 'on' : ''} onClick={() => setTextSize(s)} aria-pressed={textSize === s}>{SIZE_LABEL[s]}</button>)}
        </div>
      </div>
      <div className="prefrow">
        <span>{t('Tema')}</span>
        <div className="segmented small" role="group" aria-label={t('Tema')}>
          <button className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')} aria-pressed={theme === 'light'}><Ic as={Sun} />{t('Claro')}</button>
          <button className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')} aria-pressed={theme === 'dark'}><Ic as={Moon} />{t('Oscuro')}</button>
        </div>
      </div>
    </>
  );
}

/** Language and theme buttons of the start screen. */
export function QuickPrefs() {
  const { lang, setLang, theme, setTheme } = usePrefs();
  return (
    <div className="quickprefs">
      <button onClick={() => setLang(lang === 'es' ? 'en' : 'es')} aria-label={t('Cambiar idioma')}>{lang === 'es' ? 'EN' : 'ES'}</button>
      <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? t('Modo claro') : t('Modo oscuro')}>{theme === 'dark' ? <Sun size={18} strokeWidth={2} aria-hidden /> : <Moon size={18} strokeWidth={2} aria-hidden />}</button>
    </div>
  );
}
