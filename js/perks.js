/** Cartas de mejora entre oleadas (offline). Cada una se puede repetir hasta `max` veces. */
export const CARDS = {
  dano:     { icon: '💥', name: 'Balas pesadas',    desc: '+15% de daño',                                  max: 5, rar: 0 },
  cabeza:   { icon: '🎯', name: 'Ojo de halcón',    desc: '+30% de daño a la cabeza',                      max: 3, rar: 0 },
  recarga:  { icon: '🔄', name: 'Manos rápidas',    desc: 'Recargás 20% más rápido',                       max: 3, rar: 0 },
  cargador: { icon: '📦', name: 'Cargador ampliado', desc: '+30% de balas por cargador',                   max: 3, rar: 0 },
  cadencia: { icon: '⚡', name: 'Gatillo liviano',  desc: 'Disparás 12% más rápido',                       max: 3, rar: 0 },
  vida:     { icon: '❤️', name: 'Corazón fuerte',   desc: '+25 de vida máxima y te cura 40',               max: 4, rar: 0 },
  chaleco:  { icon: '🛡️', name: 'Chaleco',          desc: 'Recibís 12% menos de daño',                     max: 3, rar: 0 },
  mochila:  { icon: '🎒', name: 'Mochila',          desc: '+1 granada de cada tipo ahora y 1 por oleada',  max: 2, rar: 0 },
  suerte:   { icon: '🍀', name: 'Suerte',           desc: 'Los enemigos sueltan más granadas y botiquines', max: 2, rar: 0 },
  robo:     { icon: '🩸', name: 'Robo de vida',     desc: '+3 de vida por cada baja',                      max: 3, rar: 1 },
  critico:  { icon: '✴️', name: 'Golpe crítico',    desc: '10% de probabilidad de daño doble',             max: 3, rar: 1 },
  hielo:    { icon: '❄️', name: 'Balas de hielo',   desc: '10% de probabilidad de congelar',               max: 3, rar: 1 },
  fuego:    { icon: '🔥', name: 'Balas incendiarias', desc: 'Tus tiros dejan quemando al enemigo',         max: 3, rar: 1 },
  perfora:  { icon: '🏹', name: 'Perforantes',      desc: 'Las balas atraviesan a un enemigo más',         max: 2, rar: 1 },
  bomba:    { icon: '🧨', name: 'Reacción en cadena', desc: '20% de las bajas explotan',                   max: 2, rar: 2 },
  segunda:  { icon: '🕊️', name: 'Segunda vida',     desc: 'Si caés, te levantás una vez con media vida',   max: 1, rar: 2 },
};
export const RARITY = ['Común', 'Rara', 'Épica'];
const WEIGHT = [10, 5, 2];

/** Elige n cartas distintas que todavía se puedan mejorar. Las raras salen más en oleadas altas. */
export function drawCards(perks, wave, n = 3, rnd = Math.random) {
  const pool = Object.keys(CARDS).filter(k => (perks[k] || 0) < CARDS[k].max);
  const out = [];
  while (out.length < n && pool.length) {
    const w = pool.map(k => WEIGHT[CARDS[k].rar] * (CARDS[k].rar ? 1 + Math.min(wave, 12) * 0.08 : 1));
    let r = rnd() * w.reduce((a, b) => a + b, 0), i = 0;
    while (i < pool.length - 1 && (r -= w[i]) > 0) i++;
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

/** Estadísticas del arma con las mejoras aplicadas (sin tocar la original). */
export function boostWeapon(base, p) {
  const d = 1 + 0.15 * (p.dano || 0);
  return {
    ...base,
    damage: { body: Math.round(base.damage.body * d), head: Math.round(base.damage.head * d * (1 + 0.3 * (p.cabeza || 0))) },
    fireDelay: base.fireDelay * Math.pow(0.88, p.cadencia || 0),
    reload: base.reload * Math.pow(0.8, p.recarga || 0),
    mag: Math.round(base.mag * (1 + 0.3 * (p.cargador || 0))),
    pierce: (base.pierce || 1) + (p.perfora || 0),
  };
}
