import { t } from '../i18n';
export default function Disclaimer() {
  return (
    <p className="disclaimer">
      {t('App no oficial creada por aficionados. Sin relación con la NHL, la NHLPA, sus equipos ni los creadores de ningún videojuego. Los nombres y colores de los equipos se usan solo como referencia y la app no incluye logos ni marcas gráficas (los logos que importes se quedan solo en tu dispositivo).')}
    </p>
  );
}
