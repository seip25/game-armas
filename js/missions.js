/**
 * Misiones diarias: tres por día, iguales para todos (salen de la fecha).
 * Cada misión cumplida suma a career.missions, que desbloquea skins.
 */
const isKill = (f) => (t, e) => (t === 'kill' && f(e) ? 1 : 0);
const GROUPS = [
  [ // con un arma
    ['w_rev', '12 cabezas con el revólver', 12, isKill(e => e.head && e.weapon === 'revolver')],
    ['w_rifle', '35 bajas con el rifle', 35, isKill(e => e.weapon === 'rifle' && !e.boom)],
    ['w_esc', '20 bajas con la escopeta', 20, isKill(e => e.weapon === 'escopeta' && !e.boom)],
    ['w_snip', '12 cabezas con el francotirador', 12, isKill(e => e.head && e.weapon === 'francotirador')],
    ['w_smg', '30 bajas con el subfusil', 30, isKill(e => e.weapon === 'subfusil' && !e.boom)],
    ['w_pist', '12 cabezas con la pistola', 12, isKill(e => e.head && e.weapon === 'pistola')],
    ['w_dob', '20 bajas con la doble pistola', 20, isKill(e => e.weapon === 'dobles' && !e.boom)],
  ],
  [ // contra un enemigo
    ['e_zom', 'Eliminá 25 zombis', 25, isKill(e => e.model === 'zombie')],
    ['e_rob', 'Eliminá 20 robots', 20, isKill(e => e.model === 'robot')],
    ['e_ara', 'Eliminá 30 arañas', 30, isKill(e => e.model === 'spider')],
    ['e_vam', 'Eliminá 20 vampiros o murciélagos', 20, isKill(e => e.model === 'vampire' || e.model === 'bat')],
    ['e_head', '25 tiros a la cabeza mortales', 25, isKill(e => e.head)],
  ],
  [ // hazañas
    ['h_boom', '10 bajas con explosiones', 10, isKill(e => e.boom)],
    ['h_wave', 'Llegá a la oleada 7', 7, (t, e) => (t === 'wave' ? { max: e.wave } : 0)],
    ['h_boss', 'Vencé a un jefe', 1, isKill(e => e.boss)],
    ['h_streak', 'Hacé 5 rachas de triple', 5, (t, e) => (t === 'streak' && e.n === 3 ? 1 : 0)],
    ['h_arm', 'Arrancá 6 brazos de zombi', 6, (t) => (t === 'arm' ? 1 : 0)],
    ['h_cards', 'Elegí 8 cartas de mejora', 8, (t) => (t === 'card' ? 1 : 0)],
  ],
];

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Las tres misiones de un día. */
export function missionsFor(day) {
  let h = 2166136261;
  for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return GROUPS.map((g) => {
    h = Math.imul(h ^ (h >>> 13), 1540483477); h ^= h >>> 15;
    const [id, text, goal, fn] = g[(h >>> 0) % g.length];
    return { id, text, goal, fn };
  });
}

export class DailyMissions {
  /** store: { getItem, setItem }; onDone(misión) se llama una vez por misión cumplida. */
  constructor(store, onDone, now = () => new Date()) {
    this.store = store;
    this.onDone = onDone;
    this.now = now;
    this.day = '';
    this.refresh();
  }

  /** Cambia de día si pasó la medianoche. */
  refresh() {
    const day = dayKey(this.now());
    if (day === this.day) return;
    this.day = day;
    this.list = missionsFor(day);
    let saved = null;
    try { saved = JSON.parse(this.store.getItem('ga_missions')); } catch { /* sin guardar */ }
    for (const m of this.list) m.have = saved?.day === day ? Math.min(m.goal, saved.have?.[m.id] || 0) : 0;
  }

  event(type, data = {}) {
    this.refresh();
    let changed = false;
    for (const m of this.list) {
      if (m.have >= m.goal) continue;
      const r = m.fn(type, data);
      if (!r) continue;
      const next = Math.min(m.goal, r.max ? Math.max(m.have, r.max) : m.have + r);
      if (next === m.have) continue;
      m.have = next;
      changed = true;
      if (m.have >= m.goal) this.onDone(m);
    }
    if (changed) {
      try {
        this.store.setItem('ga_missions', JSON.stringify({ day: this.day, have: Object.fromEntries(this.list.map(m => [m.id, m.have])) }));
      } catch { /* noop */ }
    }
  }
}
