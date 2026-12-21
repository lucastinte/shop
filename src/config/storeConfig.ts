export const STORE_CONFIG = {
  storeName: 'Starlinkers',
  defaultWhatsApp: '5493885925942', // Código de país 549 + área 388 + 5925942
  /** Puntos de retiro y horario de atención (franja superior, portada, pie y ficha) */
  sedes: [
    { nombre: 'San Salvador de Jujuy', horario: '10 a 12 hs y 19 a 22 hs', direccion: 'Barrio Coronel Arias, cerca de Av. Presidente Perón' },
    { nombre: 'Abra Pampa', horario: 'Por la tarde', direccion: 'Barrio 23 de Agosto' },
  ] as Sede[],
};

export interface Sede {
  nombre: string;
  horario: string;
  direccion?: string;
}

/**
 * EXPERIMENTAL — Retiro en San Salvador de Jujuy.
 * Para productos de esa sede, el cliente elige pasar a retirar o mandar su
 * propio cadete/Uber (nosotros no hacemos el envío): ve la dirección, elige la
 * franja y avisa por WhatsApp cuando el cadete está en camino.
 * Poné `activo: false` para apagarlo.
 */
export const RETIRO_JUJUY = {
  activo: true,
  sede: 'San Salvador de Jujuy',
  // Solo el barrio: la dirección exacta se pasa por WhatsApp
  direccion: 'Barrio Coronel Arias, cerca de Av. Presidente Perón',
  ciudad: 'San Salvador de Jujuy',
  franjas: ['10 a 12 hs', '19 a 22 hs'],
};

/** Normaliza un texto para comparar ubicaciones (sin tildes ni mayúsculas) */
export function normKey(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Sede que corresponde a la ubicación cargada en el producto (si coincide) */
export function sedeDe(location?: string): Sede | undefined {
  if (!location) return undefined;
  const loc = normKey(location);
  return STORE_CONFIG.sedes.find(s => loc.includes(normKey(s.nombre)) || normKey(s.nombre).includes(loc));
}

/** Texto corto con las sedes: "San Salvador de Jujuy y Abra Pampa" */
export const SEDES_TEXT = STORE_CONFIG.sedes.map(s => s.nombre).join(' y ');

export type HeroArt = 'dish' | 'car';

export interface HeroBanner {
  id: string;
  kicker: string;
  title: string;
  text: string;
  cta: string;
  /** Búsqueda que se aplica al tocar el botón (si no hay resultados, solo baja al catálogo) */
  query: string;
  art: HeroArt;
}

/** Banners rotativos de la portada. Para agregar uno, sumá un objeto acá. */
export const HERO_BANNERS: HeroBanner[] = [
  {
    id: 'mini-x',
    kicker: 'Starlink',
    title: 'Starlink Mini X',
    text: 'Internet satelital compacta para llevar a donde vayas. Precio y stock a la vista.',
    cta: 'Ver Starlink Mini X',
    query: 'mini x',
    art: 'dish',
  },
  {
    id: 'car-pack',
    kicker: 'Car Pack',
    title: 'Conexión en el auto',
    text: 'Tu Starlink en el vehículo, con su adaptador para enchufarla al auto y salir a la ruta conectado.',
    cta: 'Ver Car Pack',
    query: 'car pack',
    art: 'car',
  },
];

export interface Comparativa {
  id: string;
  /** Nombre corto para la pestaña */
  tab: string;
  kicker: string;
  title: string;
  /** Frase corta de para quién es */
  ideal: string;
  /** Búsqueda que se aplica al tocar "Ver en el catálogo" */
  query: string;
  /** Link de video (YouTube, TikTok, Instagram o .mp4). Vacío = no se muestra */
  video?: string;
  /** Antena en 3D: mini, minix (Mini + Router Mini) o v4 */
  modelo3d?: 'mini' | 'minix' | 'carpack' | 'v4';
  /** Mismas etiquetas en todas las opciones: se usan también en la tabla para comparar */
  datos: { label: string; valor: string }[];
  /** Qué trae la caja (opcional) */
  incluye?: string[];
}

/**
 * Sección "¿Cuál te conviene?" de la portada: pestañas + tabla para comparar.
 * Editá los textos acá. Para sumar un video, pegá el link en `video`.
 */
export const COMPARATIVA: Comparativa[] = [
  {
    id: 'mini',
    tab: 'Mini',
    kicker: 'Solo la antena',
    title: 'Starlink Mini',
    ideal: 'Entra en una mochila y trae el WiFi adentro. Funciona con cargador de pared, power bank o el 12 V del auto.',
    query: 'mini',
    video: '',
    modelo3d: 'mini',
    datos: [
      { label: 'Velocidad', valor: 'Hasta 300 Mbps' },
      { label: 'WiFi', valor: 'WiFi 5 en la antena' },
      { label: 'Cobertura', valor: 'Hasta 112 m²' },
      { label: 'Dispositivos', valor: 'Hasta 128' },
      { label: 'Alimentación', valor: '12 a 48 V · USB‑C 100 W' },
      { label: 'Consumo', valor: '25 a 40 W' },
      { label: 'Tamaño', valor: '29,9 × 25,9 × 3,9 cm · 1,1 kg' },
      { label: 'Ideal para', valor: 'Viajes, mochila, trabajo' },
    ],
  },
  {
    id: 'mini-x',
    tab: 'Mini X',
    kicker: 'Mini + Router Mini',
    title: 'Starlink Mini X',
    ideal: 'La antena Mini con un Router Mini aparte: el doble de cobertura de WiFi para la casa y las escapadas.',
    query: 'mini x',
    video: '',
    modelo3d: 'minix',
    datos: [
      { label: 'Velocidad', valor: 'Hasta 300 Mbps' },
      { label: 'WiFi', valor: 'En la antena + Router Mini' },
      { label: 'Cobertura', valor: 'Hasta 232 m²' },
      { label: 'Dispositivos', valor: 'Hasta 128' },
      { label: 'Alimentación', valor: '220 V (12 V con cable aparte)' },
      { label: 'Consumo', valor: '25 a 40 W' },
      { label: 'Tamaño', valor: '29,9 × 25,9 × 3,9 cm · 1,1 kg' },
      { label: 'Ideal para', valor: 'Casa y escapadas' },
    ],
    incluye: [
      'Antena Mini con WiFi integrado', 'Pie', 'Adaptador de tubo y soporte plano', 'Router Mini',
      'Soporte y fuente del Router Mini', 'Fuente de alimentación', 'Cable de 15 m',
    ],
  },
  {
    id: 'car-pack',
    tab: 'Car Pack',
    kicker: 'Mini para el auto',
    title: 'Mini Car Pack',
    ideal: 'La Mini lista para viajar: se enchufa al 12 V del vehículo con el adaptador incluido, o a 220 V en casa.',
    query: 'car pack',
    video: '',
    modelo3d: 'carpack',
    datos: [
      { label: 'Velocidad', valor: 'Hasta 300 Mbps' },
      { label: 'WiFi', valor: 'WiFi 5 en la antena' },
      { label: 'Cobertura', valor: 'Hasta 112 m²' },
      { label: 'Dispositivos', valor: 'Hasta 128' },
      { label: 'Alimentación', valor: '220 V o 12 V (adaptador incluido)' },
      { label: 'Consumo', valor: '25 a 40 W' },
      { label: 'Tamaño', valor: '29,9 × 25,9 × 3,9 cm · 1,1 kg' },
      { label: 'Ideal para', valor: 'Autos, pickups, motorhomes' },
    ],
    incluye: [
      'Antena Mini con WiFi integrado', 'Pie', 'Cable de 15 m', 'Fuente de alimentación',
      'Mini Car Adapter 12 V', 'Cable Mini USB‑C',
    ],
  },
  {
    id: 'v4',
    tab: 'V4',
    kicker: 'Estándar',
    title: 'Starlink V4',
    ideal: 'La antena grande con Router WiFi 6: más velocidad y más alcance para el hogar o el campo.',
    query: 'v4',
    video: '',
    modelo3d: 'v4',
    datos: [
      { label: 'Velocidad', valor: 'Hasta 400 Mbps' },
      { label: 'WiFi', valor: 'Router 3 WiFi 6 (incluido)' },
      { label: 'Cobertura', valor: 'Hasta 297 m²' },
      { label: 'Dispositivos', valor: 'Hasta 235' },
      { label: 'Alimentación', valor: '220 V' },
      { label: 'Consumo', valor: '75 a 100 W' },
      { label: 'Tamaño', valor: '59,4 × 38,3 × 4 cm · 2,9 kg' },
      { label: 'Ideal para', valor: 'Hogar, campo, varios equipos' },
    ],
    incluye: ['Antena Estándar V4', 'Pie', 'Router 3 WiFi 6', 'Cable Starlink de 15 m', 'Cable AC de 1,5 m', 'Fuente 220 V'],
  },
];

/** Aclaraciones que se muestran en "¿Cuál te conviene?" (valen para todos los kits) */
export const KITS_NOTAS: { icon: 'sellado' | 'contrato' | 'plan' | 'ml'; titulo: string; texto: string }[] = [
  { icon: 'sellado', titulo: 'Nuevos y sellados', texto: 'Salvo que la publicación diga lo contrario.' },
  { icon: 'contrato', titulo: 'Sin contrato mensual', texto: 'El servicio se puede pausar y reactivar cuando quieras.' },
  { icon: 'plan', titulo: 'Elegís tu plan', texto: 'Lo activás a tu nombre, sin ataduras de cuenta.' },
  { icon: 'ml', titulo: 'Los mismos de Mercado Libre', texto: 'Los mismos kits, comprados directo con nosotros.' },
];

/**
 * Genera un enlace a WhatsApp limpio.
 * @param text Mensaje a pre-escribir.
 * @param phone Número de teléfono destino (opcional, usa el predeterminado si no se pasa).
 */
export function getWhatsAppUrl(text: string, phone: string = STORE_CONFIG.defaultWhatsApp): string {
  const cleanPhone = phone.replace(/\D/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}
