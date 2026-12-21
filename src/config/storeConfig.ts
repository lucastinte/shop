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
  kicker: string;
  title: string;
  /** Frase corta de para quién es */
  ideal: string;
  /** Búsqueda que se aplica al tocar "Ver en el catálogo" */
  query: string;
  /** Link de video (YouTube, TikTok, Instagram o .mp4). Vacío = no se muestra */
  video?: string;
  destacado?: boolean;
  /** Muestra la antena en 3D */
  modelo3d?: 'mini' | 'v4';
  datos: { label: string; valor: string }[];
}

/**
 * Sección "¿Cuál te conviene?" de la portada. Editá los textos acá.
 * Para sumar un video, pegá el link en `video`.
 */
export const COMPARATIVA: Comparativa[] = [
  {
    id: 'car-pack-mini-x',
    kicker: 'Car Pack',
    title: 'Starlink Mini X',
    ideal: 'Para viajar: liviana, se enchufa al 12 V del auto y tiene el WiFi incorporado.',
    query: 'car pack',
    video: '',
    destacado: true,
    modelo3d: 'mini',
    datos: [
      { label: 'Tamaño', valor: '29,9 × 25,9 × 3,9 cm · 1,1 kg' },
      { label: 'Router WiFi', valor: 'Incorporado en la antena' },
      { label: 'Consumo', valor: '25 a 40 W' },
      { label: 'En el auto', valor: 'Directo al 12 V con su adaptador' },
      { label: 'Ideal para', valor: 'Ruta, camioneta, camping' },
    ],
  },
  {
    id: 'car-pack-v4',
    kicker: 'Car Pack',
    title: 'Starlink V4',
    ideal: 'Más antena y más alcance de WiFi: para casa de campo, obra o vehículo grande.',
    query: 'car pack',
    video: '',
    modelo3d: 'v4',
    datos: [
      { label: 'Tamaño', valor: '59,4 × 38,3 × 4 cm · 2,9 kg' },
      { label: 'Router WiFi', valor: 'Aparte (viene incluido)' },
      { label: 'Consumo', valor: '75 a 100 W' },
      { label: 'En el auto', valor: 'Con su adaptador, necesita más batería' },
      { label: 'Ideal para', valor: 'Varios equipos conectados a la vez' },
    ],
  },
  {
    id: 'solo-mini',
    kicker: 'Solo la antena',
    title: 'Starlink Mini',
    ideal: 'Si la vas a usar en casa o con power bank. El kit del auto lo podés sumar después.',
    query: 'mini',
    video: '',
    modelo3d: 'mini',
    datos: [
      { label: 'Tamaño', valor: '29,9 × 25,9 × 3,9 cm · 1,1 kg' },
      { label: 'Router WiFi', valor: 'Incorporado en la antena' },
      { label: 'Consumo', valor: '25 a 40 W' },
      { label: 'Alimentación', valor: 'Cargador de pared o USB‑C (100 W)' },
      { label: 'Ideal para', valor: 'Casa, trabajo, viajes en micro' },
    ],
  },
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
