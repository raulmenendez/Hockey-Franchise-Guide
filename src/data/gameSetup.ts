/**
 * Recommended game setup so the simulation stays close to real hockey.
 * Setting names stay in English, as the game shows them; the explanation comes in both languages.
 * EA does not publish the list of offline Franchise options, so only what the sources below name is here.
 */
export type Tone = 'on' | 'off' | 'neutral';

export interface SetupRow {
  setting: string;
  value: string;
  tone: Tone;
  es: string;
  en: string;
}

export interface SetupGroup {
  id: string;
  es: string;
  en: string;
  noteEs?: string;
  noteEn?: string;
  rows: SetupRow[];
}

export const SETUP_GROUPS: SetupGroup[] = [
  {
    id: 'franchise',
    es: 'Al empezar la franquicia',
    en: 'When you start the franchise',
    noteEs: 'Lo importante para que la temporada siga la real y la app te sirva de guía. Son consejos nuestros: los nombres de los menús pueden ser otros en tu versión.',
    noteEn: 'What matters most so the season follows the real one and the app can guide you. This is our own advice: menu names may differ in your version.',
    rows: [
      { setting: 'Rosters', value: 'The latest', tone: 'on',
        es: 'Descarga la última actualización de plantillas antes de crear la partida. La app carga las reales de hoy, así que si tu partida empieza con las del lanzamiento verás diferencias: corrígelas en Traspasos y Fichajes.',
        en: 'Download the latest roster update before creating the save. The app loads today’s real rosters, so a save started with the launch ones will differ: fix that in Trades and Signings.' },
      { setting: 'Teams controlled', value: '1 (your team)', tone: 'neutral',
        es: 'Controla solo tu equipo y deja que la CPU lleve los otros 31. Para copiar los movimientos reales de otros equipos tendrías que controlarlos también.',
        en: 'Control only your team and let the CPU run the other 31. To copy real moves between other teams you would have to control them too.' },
      { setting: 'Injuries', value: 'ON', tone: 'on',
        es: 'Las lesiones forman parte de una temporada de 84 partidos; sin ellas tu profundidad y el portero suplente no cuentan.',
        en: 'Injuries are part of an 84-game season; without them your depth and backup goalie do not matter.' },
      { setting: 'Salary Cap', value: 'ON', tone: 'on',
        es: 'El tope real de 2026-27 son 104 M$. El Asesor lo tiene en cuenta en lo que te propone.',
        en: 'The real 2026-27 cap is $104M. The Advisor keeps it in mind in what it suggests.' },
    ],
  },
  {
    id: 'connected',
    es: 'Si juegas en línea (Connected Franchise)',
    en: 'If you play online (Connected Franchise)',
    noteEs: 'Lo nuevo de NHL 27: una franquicia compartida con amigos.',
    noteEn: 'New in NHL 27: a franchise shared with friends.',
    rows: [
      { setting: 'League size', value: '3–32 teams', tone: 'neutral',
        es: 'Cada persona lleva un equipo y un comisionado dirige la liga.',
        en: 'Each person runs a team and a commissioner runs the league.' },
      { setting: 'Trades and claims', value: 'Commissioner approval', tone: 'on',
        es: 'El comisionado aprueba los traspasos y las reclamaciones. Cada traspaso admite 5 jugadores como mucho.',
        en: 'The commissioner approves trades and claims. A trade takes 5 players at most.' },
      { setting: 'Salary Cap', value: 'Fix it before you play', tone: 'neutral',
        es: 'Puedes pasarte del tope un momento, pero tienes que arreglarlo antes de tu siguiente partido.',
        en: 'You can go over the cap for a while, but you must fix it before your next game.' },
      { setting: 'Fantasy draft / progression', value: 'Not this year', tone: 'off',
        es: 'El modo en línea no los trae en su primer año.',
        en: 'The online mode does not have them in its first year.' },
    ],
  },
  {
    id: 'gameplay',
    es: 'Partidos que juegas tú',
    en: 'Games you play yourself',
    noteEs: 'Para que tus partidos acaben con marcadores creíbles. Van con los sliders de la otra pestaña.',
    noteEn: 'So your games end with believable scores. They go with the sliders in the other tab.',
    rows: [
      { setting: 'Difficulty', value: 'Superstar', tone: 'neutral',
        es: 'Es la base de los sliders de la otra pestaña. Si te cuesta, baja a All-Star: hay otro set de la comunidad pensado para esa dificultad (enlace abajo). Los niveles son Rookie, Semi-Pro, Pro, All-Star y Superstar.',
        en: 'It is what the sliders in the other tab are built on. If it is too hard, drop to All-Star: another community set is made for it (link below). The levels are Rookie, Semi-Pro, Pro, All-Star and Superstar.' },
      { setting: 'Rules', value: 'NHL', tone: 'on',
        es: 'Reglas de la NHL, con la prórroga y los penaltis de la temporada regular.',
        en: 'NHL rules, with regular-season overtime and shootout.' },
      { setting: 'Period Length', value: '9–10 min', tone: 'on',
        es: 'Los dos sets de la comunidad coinciden: 9 minutos en uno y 10 en el otro.',
        en: 'Both community sets agree: 9 minutes in one and 10 in the other.' },
    ],
  },
];

export interface Slider { name: string; value: number | string }

/**
 * Community sliders by Liam052497 (0–100 in the game), for Superstar and 9-minute periods.
 * Two numbers are CPU / you.
 */
export const SLIDER_GROUPS: { es: string; en: string; sliders: Slider[] }[] = [
  { es: 'General', en: 'General', sliders: [
    { name: 'Attribute Effects', value: 5 }, { name: 'Broken Stick', value: 66 }, { name: 'Fatigue Effect', value: 70 },
    { name: 'Fatigue Recovery', value: 58 }, { name: 'Injury Occurrence', value: 71 },
  ] },
  { es: 'Patinaje', en: 'Skating', sliders: [
    { name: 'Back Skating', value: 80 }, { name: 'Puck Carrier Skating', value: 93 }, { name: 'Puck Carrier Agility', value: 40 },
    { name: 'Acceleration', value: 24 }, { name: 'Skating Speed', value: 44 }, { name: 'Skating Agility', value: 45 }, { name: 'Skating Impact', value: 50 },
  ] },
  { es: 'Tiro', en: 'Shooting', sliders: [
    { name: 'One Timer Accuracy', value: 49 }, { name: 'Shot Accuracy', value: 46 }, { name: 'Shot Power', value: 62 },
    { name: 'Slap Shot Accuracy', value: 38 }, { name: 'Slap Shot Power', value: 39 },
  ] },
  { es: 'Pase', en: 'Passing', sliders: [
    { name: 'Pass Assist', value: 40 }, { name: 'Min Pass Speed', value: 38 }, { name: 'Max Pass Speed', value: 85 }, { name: 'Saucer Pass', value: 70 },
    { name: 'Pass Accuracy', value: '65 / 70' }, { name: 'Interceptions', value: 25 }, { name: 'Reception Ease', value: 30 },
  ] },
  { es: 'Control del disco', en: 'Puck control', sliders: [
    { name: 'Puck Control', value: 10 }, { name: 'Deking Impact', value: 40 }, { name: 'Spin Deke', value: 86 },
    { name: 'Puck Control Rating Effect', value: 40 }, { name: 'Pickup Type', value: 55 }, { name: 'Bouncing Puck', value: 7 },
  ] },
  { es: 'Porteros', en: 'Goalies', sliders: [
    { name: 'Cover Frequency', value: 99 }, { name: 'Passing', value: 40 }, { name: 'Screen Effect', value: 90 },
    { name: 'Screen Persistence', value: 72 }, { name: 'Save Reaction', value: 5 }, { name: 'Cross Crease', value: 8 },
  ] },
  { es: 'Cargas y defensa', en: 'Checking and defense', sliders: [
    { name: 'Board Effects', value: 100 }, { name: 'Hitting Assistance', value: 14 }, { name: 'Hitting Power', value: 3 }, { name: 'Aggression', value: 5 },
    { name: 'Stumble Threshold', value: 99 }, { name: 'Fall Ease', value: 30 }, { name: 'Poke Check Accuracy', value: 100 },
    { name: 'Poke Check Power', value: 6 }, { name: 'Stick Lift', value: 100 },
  ] },
  { es: 'Penalizaciones', en: 'Penalties', sliders: [
    { name: 'CPU Penalties', value: 90 }, { name: 'Teammate Penalties', value: 80 }, { name: 'Tripping', value: 100 }, { name: 'Slashing', value: 14 },
    { name: 'Elbowing', value: 60 }, { name: 'High Sticking', value: 100 }, { name: 'Cross Checking', value: 58 }, { name: 'Boarding', value: 33 },
    { name: 'Charging', value: 66 }, { name: 'Delay of Game', value: 76 }, { name: 'Holding', value: '69 / 62' }, { name: 'Hooking', value: 100 }, { name: 'Interference', value: 92 },
  ] },
  { es: 'CPU', en: 'CPU', sliders: [
    { name: 'CPU Difficulty Adjustment', value: 2 }, { name: 'CPU Faceoff', value: 48 }, { name: 'CPU Fight', value: 56 }, { name: 'CPU Strategy Adjustment', value: 2 },
  ] },
];

export const SETUP_SOURCES = [
  { label: 'RealSport101 · NHL 27 sliders (Liam052497)', url: 'https://realsport101.com/article/the-ultimate-nhl-27-slider-settings-for-authentic-hockey-gameplay' },
  { label: 'EA Forums · NHL 27 slider set (All-Star, 10 min)', url: 'https://forums.ea.com/discussions/nhl-27-general-discussion-en/ultimate-gameplay-slider-set/13874934' },
  { label: 'SportsGamer · Connected Franchise', url: 'https://sportsgamer.gg/community/news/ea-sports-nhl/nhl-27-connected-franchise-shows-its-paperwork-r1627/' },
  { label: 'The Outerhaven · Connected Franchise', url: 'https://theouterhaven.net/ea-sports-nhl-27-gets-deep-into-connected-franchise-mode/' },
  { label: 'EA · NHL 27 accessibility (difficulty levels)', url: 'https://www.ea.com/able/resources/nhl/nhl-27' },
];
