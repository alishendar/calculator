// Moteur de calcul du Calculator utilisable hors navigateur (API /api/calc, outils d'Arès).
// Il charge les MÊMES fichiers que l'Atelier charges (frontend/atelier/*.js) dans un contexte isolé :
// une seule source pour les formules et les tableaux SIA, pas de copie à maintenir.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath, pathToFileURL} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPTS = ['data.js', 'wind-extra.js', 'wind-references.js', 'wind-model.js', 'wind-special-calculation.js', 'snow-model.js'];
const TERRAINS = ['II', 'IIa', 'III', 'IV'];
// Formes de bâtiment → tableaux de l'annexe C de SIA 261:2020 parmi lesquels choisir le cas type.
const FORMES = {'toit plat': ['31', '32', '58', '59a', '59b', '60a', '60b'], 'deux pans': ['33', '34', '35', '36', '37', '38', '39'],
  'un pan': ['40'], asymetrique: ['41'], sheds: ['42', '43'], 'pans coupes': ['44'], 'aeration': ['45'],
  ouvert: ['46', '47', '48', '49'], tribune: ['50'], marquise: ['51', '52', '53', '54', '55', '56'], 'avant-toit': ['57a', '57b', '57c', '57d']};
const r3 = v => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v);

export class CalcError extends Error {}
const fail = msg => { throw new CalcError(msg); };
const num = (v, label, {min = -Infinity, max = Infinity, required = true} = {}) => {
  if (v === undefined || v === null || v === '') { if (required) fail(`${label} manquant.`); return undefined; }
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) fail(`${label} invalide : ${v} (attendu entre ${min} et ${max}).`);
  return n;
};

export async function createEngine(frontendDir = path.resolve(here, '../../../frontend')) {
  const atelier = path.join(frontendDir, 'atelier');
  const ctx = vm.createContext({});
  for (const f of SCRIPTS) vm.runInContext(fs.readFileSync(path.join(atelier, f), 'utf8'), ctx, {filename: f});
  // Les déclarations « const » d'un script ne sont pas des propriétés du contexte : on les expose une fois.
  const A = vm.runInContext(`({WIND_TABLES, TABLE_IDS, USES, profile, windProfileDetails, windPressure, snowGround, snowModel,
    selectedWindCases, tableAngles, geometryIssues, nearbyWindTables, windFamilyOf, windSurfaceGroup, windEnvelope, specialWindTable})`, ctx);
  // pathToFileURL : sous Windows, import('C:\\…') échoue (ce n'est pas une URL) → catalogue vide sans erreur visible.
  const {profiles} = await import(pathToFileURL(path.join(frontendDir, 'sections/catalog.mjs')).href);

  // ---------- Vent : SIA 261:2020 § 6, annexe C (tableaux 31–60) ----------
  function vent(p = {}) {
    const qp0 = num(p.qp0, 'qp0 (pression dynamique de référence, kN/m², carte SIA 261)', {min: 0.5, max: 4});
    const terrain = String(p.terrain ?? '').trim();
    if (!TERRAINS.includes(terrain)) fail(`Catégorie de terrain invalide : « ${terrain} » (II, IIa, III ou IV).`);
    const h = num(p.h, 'Hauteur h (m)', {min: 0.1, max: 200}), b = num(p.b, 'Largeur b (m)', {min: 0.1}), d = num(p.d, 'Profondeur d (m)', {min: 0.1});
    let table = p.tableau == null || p.tableau === '' ? null : String(p.tableau).trim().replace(/^tableau\s*/i, '');
    const s = {b, d, h, windFamily: 'all', doorState: 'closed', opening: 'dominant', faces: ['A'], includeCpi: p.inclure_cpi !== false};
    const forme = String(p.forme ?? 'toit plat').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const ids = FORMES[forme] ?? fail(`Forme « ${p.forme} » : ${Object.keys(FORMES).join(', ')}.`);
    const pente = num(p.pente, 'Pente du toit (°)', {min: -15, max: 90, required: false});
    const pitchOf = id => A.WIND_TABLES[id].roofPitchDegrees ?? (Number(/(-?\d+)°/.exec(A.WIND_TABLES[id].name)?.[1]) || 0);
    const proches = A.nearbyWindTables({...s, table: '32'}, 100).filter(x => ids.some(i => x.id === i))
      .map(x => ({...x, score: x.score + (pente === undefined ? 0 : Math.abs(pitchOf(x.id) - pente) / 10)}))
      .sort((a, b) => a.score - b.score).slice(0, 4)
      .map(x => ({tableau: x.id, nom: A.WIND_TABLES[x.id]?.name, page: A.WIND_TABLES[x.id]?.page, ecart: r3(x.score)}));
    let choixAuto = false;
    if (!table) { table = proches[0]?.tableau; choixAuto = true; }
    if (A.specialWindTable(table) && !A.WIND_TABLES[table]) fail(`Le tableau ${table} (cas spécial : panneaux, profils, ponts…) n'est calculable que dans l'Atelier charges du Calculator.`);
    const t = A.WIND_TABLES[table];
    if (!t) fail(`Tableau ${table} inconnu. Tableaux disponibles : ${A.TABLE_IDS.join(', ')}.`);
    s.table = table;
    const ouv = String(p.ouvertures ?? 'ferme').toLowerCase();
    if (ouv.startsWith('acc')) s.doorState = 'accidental'; else if (ouv.startsWith('ouv')) s.doorState = 'open'; else s.doorState = 'closed';
    if (p.face_ouverte) s.faces = [String(p.face_ouverte).toUpperCase().slice(0, 1)];
    const angles = A.tableAngles(table);
    let dirs = angles;
    if (p.incidence !== undefined && p.incidence !== null && !/^tout/i.test(String(p.incidence))) {
      const a = Number(p.incidence);
      if (!angles.includes(a)) fail(`Incidence ${p.incidence}° absente du tableau ${table} (incidences : ${angles.join(', ')}°).`);
      dirs = [a];
    }
    const pd = A.windProfileDetails(h, terrain), qp = qp0 * pd.ch;
    const rows = dirs.flatMap(a => A.selectedWindCases(s, a)).map(r => ({
      ...r, pe: qp * r.ce, pi: r.ci === null ? null : qp * r.ci, p: r.ci === null ? null : A.windPressure(qp, r.ce, r.ci),
      surface: A.windSurfaceGroup(r, table),
    }));
    const ligne = r => r && {zone: r.zone, incidence: r.angle, cpe: r.ce, cpi: r.ci, cas: r.case, p_net: r3(r.p ?? r.pe)};
    const zones = A.windEnvelope(rows).map(z => ({zone: z.zone, local: /^[a-z]/.test(z.zone), pression_max: ligne(z.pressure), succion_min: ligne(z.suction), pression_exterieure_seule: z.exteriorOnly}));
    const avertissements = [...A.geometryIssues(table, s).map(w => `Écart au cas type du tableau ${table} : ${w} Les coefficients du tableau sont appliqués sans modification.`)];
    if (choixAuto) avertissements.push(`Tableau ${table} choisi automatiquement parmi les cas « ${forme} » (le plus proche de h/d, b/d${pente === undefined ? '' : ' et de la pente'}) : à confirmer selon la forme réelle du bâtiment.`);
    if (t.expertGeometry) avertissements.push('Bâtiment élevé : comportement dynamique à contrôler séparément.');
    avertissements.push('qp0 doit être relevé sur la carte SIA 261 (https://261.sia.ch) pour le lieu exact ; sites exceptionnels (sommet, arête, talus) : étude spécifique.');
    return {
      norme: 'SIA 261:2020', chapitre: '§ 6.2 et annexe C',
      donnees: {qp0, terrain, h, b, d, tableau: table, nom_tableau: t.name, page_norme: t.page, incidences: dirs, ouvertures: {closed: 'bâtiment fermé', accidental: 'ouverture accidentelle', open: 'ouverture maintenue ouverte'}[s.doorState], face_ouverte: s.doorState === 'closed' ? null : s.faces[0]},
      profil: {formule: 'ch = 1,6 · [(z/zg)^αr + 0,375]²', z: r3(pd.z), zg: pd.zg, alpha_r: pd.alpha, z_min: pd.zmin, terrain_applique: pd.effective, ch: r3(pd.ch)},
      qp: r3(qp), formule_qp: `qp = ch · qp0 = ${r3(pd.ch)} × ${qp0} = ${r3(qp)} kN/m²`,
      formule_pression: 'p_net = qp · (cpe − cpi) ; pe = qp · cpe',
      zones, unite: 'kN/m² (valeurs caractéristiques ; + = pression, − = succion)',
      tableaux_proches: proches, avertissements,
    };
  }

  // ---------- Neige : SIA 261:2020 § 5 ----------
  const ROOFS = {plat: 'flat', 'un pan': 'single', monopente: 'single', 'deux pans': 'two', 'deux versants': 'two', multiple: 'multi', sheds: 'multi', decrochement: 'stepped', 'à décrochement': 'stepped', flat: 'flat', single: 'single', two: 'two', multi: 'multi', stepped: 'stepped'};
  function neige(p = {}) {
    const ref = p.h0 !== undefined && p.h0 !== null && p.h0 !== '';
    const altitude = num(p.altitude, 'Altitude du site (m)', {min: 0, max: 2000, required: !ref});
    const h0 = ref ? num(p.h0, 'Altitude de référence h0 (m)', {min: 0, max: 3000}) : undefined;
    const roof = ROOFS[String(p.toiture ?? 'plat').toLowerCase().normalize('NFC')] ?? fail(`Toiture « ${p.toiture} » : plat, un pan, deux pans, multiple ou decrochement.`);
    const ce = num(p.ce ?? 1, 'Coefficient d’exposition Ce', {min: 0.5, max: 1.5});
    const L = num(p.longueur, 'Longueur de toiture L (m)', {min: 0.1});
    const s = {snowInput: ref ? 'reference' : 'altitude', snowH0: h0, altitude: altitude ?? h0, correction: num(p.correction ?? 0, 'Correction d’altitude (m)', {min: -1000, max: 1000}),
      snowMapOK: true, exposure: ce, roof, snowLength: L, snowObstruct: Boolean(p.neige_retenue),
      pitch: num(p.pente ?? 0, 'Pente du versant 1 (°)', {min: 0, max: 90}), pitch2: num(p.pente2 ?? p.pente ?? 0, 'Pente du versant 2 (°)', {min: 0, max: 90}),
      snowRun1: num(p.projection1, 'Projection horizontale du versant 1 (m)', {min: 0.1, required: ['single', 'two', 'multi', 'stepped'].includes(roof)}),
      snowRun2: num(p.projection2, 'Projection horizontale du versant 2 (m)', {min: 0.1, required: ['two', 'multi'].includes(roof)}),
      snowDepth: num(p.profondeur, 'Profondeur horizontale D (m)', {min: 0.1, required: ['flat', 'stepped'].includes(roof)}),
      stepDrop: num(p.hauteur_decrochement, 'Hauteur du décrochement Δh (m)', {min: 0.1, required: roof === 'stepped'}),
      upperRoof: p.toiture_superieure_plate ? 'flat' : 'pitched'};
    const m = A.snowModel(s);
    if (m.issues.filter(i => !/carte SIA/.test(i)).length) fail(m.issues.join(' '));
    const avertissements = [...m.warnings];
    if (!ref) avertissements.push(`h0 pris égal à l'altitude du site${s.correction ? ' corrigée' : ''} (${r3(m.h0)} m) : vérifier sur la carte SIA 261 (https://261.sia.ch) si une correction de zone s'applique.`);
    return {
      norme: 'SIA 261:2020', chapitre: '§ 5.2 (sk) et § 5.3 (coefficients de forme μ)',
      donnees: {h0: r3(m.h0), ce, ct: 1, toiture: roof, pente1: s.pitch, pente2: s.pitch2, longueur: L},
      sk: r3(m.sk), formule_sk: `sk = max(0,9 ; 0,4 · [1 + (h0/350)²]) = max(0,9 ; 0,4 · [1 + (${r3(m.h0)}/350)²]) = ${r3(m.sk)} kN/m²`,
      formule_q: `qk = μ · Ce · Ct · sk = μ × ${ce} × 1 × ${r3(m.sk)} = μ × ${r3(m.factor)} kN/m²`,
      cas: m.cases.map(c => ({nom: c.name, q_max: r3(c.max), resultante_kN: r3(c.total), zones: c.zones.map(z => ({zone: z.name, longueur: r3(z.length), largeur: r3(z.width), mu_debut: r3(z.muStart), mu_fin: r3(z.muEnd), q_debut: r3(z.qStart), q_fin: r3(z.qEnd), force_kN: r3(z.force)}))})),
      q_max: r3(m.max), unite: 'kN/m² (valeurs caractéristiques)', avertissements,
    };
  }

  // ---------- Charges utiles : SIA 261:2020 tableau 8 (+ rectificatif C2:2026) ----------
  function chargesUtiles(p = {}) {
    const cat = String(p.categorie ?? '').trim().toUpperCase().replace('G2A', 'G2a').replace('G2B', 'G2b');
    const liste = Object.entries(A.USES).map(([k, [nom, qk, Qk]]) => ({categorie: k, usage: nom, qk, Qk}));
    if (!cat) return {norme: 'SIA 261:2020', chapitre: '§ 8.2, tableau 8 (rectificatif C2:2026)', tableau: liste, unite: 'qk kN/m², Qk kN'};
    const row = liste.find(x => x.categorie === cat) ?? fail(`Catégorie « ${p.categorie} » inconnue : ${liste.map(x => x.categorie).join(', ')}.`);
    return {norme: 'SIA 261:2020', chapitre: '§ 8.2, tableau 8 (rectificatif C2:2026)', ...row, unite: 'qk kN/m², Qk kN',
      remarque: row.qk === null ? 'Catégorie E : valeurs à fixer selon l’exploitation (convention d’utilisation).' : 'qk et Qk se vérifient séparément (ne pas additionner), sauf indication contraire des notes du tableau.'};
  }

  // ---------- Profilés acier : C5 SZS 2007 ----------
  const cle = s => String(s ?? '').toUpperCase().replace(/[\s\-_]+/g, '').replace('×', 'X');
  const index = new Map(Object.keys(profiles).map(k => [cle(k), k]));
  function profil(p = {}) {
    const nom = index.get(cle(p.profil));
    if (!nom) {
      const q = cle(p.profil).replace(/\d.*$/, '');
      const exemples = [...index.values()].filter(k => !q || cle(k).startsWith(q)).slice(0, 12);
      fail(`Profilé « ${p.profil} » introuvable dans la C5 SZS (familles : ${[...new Set(Object.values(profiles).map(x => x.family))].join(', ')}). Exemples : ${exemples.join(', ')}.`);
    }
    const x = profiles[nom];
    const out = {source: 'SZS C5 (2007)', page: x.page, profil: nom, famille: x.family,
      dimensions_mm: Object.fromEntries(['h', 'b', 'tw', 'tf', 't', 'r'].filter(k => x[k] != null).map(k => [k, r3(x[k])])),
      masse_kg_m: x.mass, A_cm2: r3(x.A), Avz_cm2: r3(x.Avz), Avy_cm2: r3(x.Avy), Iy_cm4: r3(x.Iy), Wy_cm3: r3(x.Wy), Iz_cm4: r3(x.Iz), Wz_cm3: r3(x.Wz), K_cm4: r3(x.K)};
    const L = num(p.longueur_m, 'Longueur (m)', {min: 0, required: false});
    if (L !== undefined) out.masse_totale_kg = r3(x.mass * L * num(p.quantite ?? 1, 'Quantité', {min: 0}));
    if (p.acier) {
      const fy = {S235: 235, S275: 275, S355: 355, S460: 460}[String(p.acier).toUpperCase().replace(/\s/g, '')] ?? fail('Acier : S235, S275, S355 ou S460.');
      const g = 1.05, fd = fy / g;
      out.resistances_elastiques = {norme: 'SIA 263:2013', acier: String(p.acier).toUpperCase(), fy_MPa: fy, gamma_M1: g,
        N_Rd_kN: r3(x.A * 100 * fd / 1e3), formule_N: 'N_Rd = A · fy / γM1',
        My_el_Rd_kNm: r3(x.Wy * 1e3 * fd / 1e6), formule_My: 'My,el,Rd = Wy · fy / γM1',
        Mz_el_Rd_kNm: x.Wz ? r3(x.Wz * 1e3 * fd / 1e6) : null,
        Vz_Rd_kN: x.Avz ? r3(x.Avz * 100 * fd / Math.sqrt(3) / 1e3) : null, formule_V: 'V_Rd = Av · fy / (√3 · γM1)',
        remarque: 'Résistances de section élastiques, sans stabilité (flambage, déversement, voilement) : à vérifier séparément.'};
    }
    return out;
  }

  return {vent, neige, chargesUtiles, profil, tables: () => A.TABLE_IDS.map(id => ({tableau: id, nom: A.WIND_TABLES[id].name, page: A.WIND_TABLES[id].page}))};
}

// Définitions des outils (format « function calling » OpenAI / OpenRouter), servies par GET /api/calc.
export const TOOLS = [
  {name: 'vent', description: "Pressions de vent caractéristiques selon SIA 261:2020 (§ 6, annexe C, tableaux 31–60) avec le moteur validé du Calculator Sottas : ch, qp, cpe/cpi et pressions nettes par zone (enveloppe sur les incidences). qp0 doit venir de la carte SIA 261 ou de l'utilisateur ; ne jamais l'inventer.",
    parameters: {type: 'object', required: ['qp0', 'terrain', 'h', 'b', 'd'], properties: {
      qp0: {type: 'number', description: 'Pression dynamique de référence en kN/m² (carte SIA 261, ex. 0,9 / 1,1 / 1,3)'},
      terrain: {type: 'string', enum: TERRAINS, description: 'Catégorie de terrain : II rive lacustre, IIa grande plaine, III localité / milieu rural, IV zone urbaine étendue'},
      h: {type: 'number', description: 'Hauteur du bâtiment (m)'}, b: {type: 'number', description: 'Largeur perpendiculaire au vent (m)'}, d: {type: 'number', description: 'Profondeur dans le sens du vent (m)'},
      forme: {type: 'string', enum: Object.keys(FORMES), description: 'Forme du bâtiment / toit (défaut toit plat) : sert à choisir le tableau quand il n’est pas donné'},
      pente: {type: 'number', description: 'Pente du toit (°), pour choisir le tableau des toits à pans'},
      tableau: {type: 'string', description: 'Tableau de l’annexe C (31 à 60, ex. "32" toit plat cubique). Vide = cas type le plus proche de la forme'},
      incidence: {type: 'string', description: 'Angle d’incidence (0, 15, 45, 90…) ou "toutes" (défaut, enveloppe)'},
      ouvertures: {type: 'string', enum: ['ferme', 'accidentelle', 'ouverte'], description: 'Bâtiment fermé (défaut) ou ouverture dominante'},
      face_ouverte: {type: 'string', enum: ['A', 'B', 'C', 'D'], description: 'Face de l’ouverture dominante'},
    }}},
  {name: 'neige', description: 'Charge de neige caractéristique selon SIA 261:2020 § 5 avec le moteur du Calculator : sk depuis h0, coefficients de forme μ et qk par zone et par cas de charge.',
    parameters: {type: 'object', required: ['longueur'], properties: {
      altitude: {type: 'number', description: 'Altitude du site (m) ; h0 = altitude + correction'}, h0: {type: 'number', description: 'Altitude de référence h0 (m) relevée sur la carte SIA, si connue'},
      correction: {type: 'number', description: 'Correction d’altitude de la carte SIA (m), défaut 0'},
      toiture: {type: 'string', enum: ['plat', 'un pan', 'deux pans', 'multiple', 'decrochement']},
      pente: {type: 'number', description: 'Pente du versant 1 (°)'}, pente2: {type: 'number', description: 'Pente du versant 2 (°)'},
      longueur: {type: 'number', description: 'Longueur de toiture L parallèle au faîtage (m)'},
      profondeur: {type: 'number', description: 'Profondeur horizontale D (toit plat / toiture basse) (m)'},
      projection1: {type: 'number', description: 'Projection horizontale du versant 1 (m)'}, projection2: {type: 'number', description: 'Projection horizontale du versant 2 (m)'},
      hauteur_decrochement: {type: 'number', description: 'Hauteur du décrochement Δh (m)'},
      ce: {type: 'number', description: 'Coefficient d’exposition Ce : 1,0 normal (défaut), 0,8 fortement exposé, 1,2 protégé'},
      neige_retenue: {type: 'boolean', description: 'Arrêts de neige / neige ne pouvant glisser'},
    }}},
  {name: 'charges_utiles', description: 'Charges utiles qk (kN/m²) et Qk (kN) par catégorie d’utilisation, SIA 261:2020 tableau 8 (rectificatif C2:2026). Sans catégorie : tout le tableau.',
    parameters: {type: 'object', properties: {categorie: {type: 'string', description: 'A1, A2, A3, B, C1, C2, C3, D, E, F, G1, G2a, G2b, H ; vide = tableau complet'}}}},
  {name: 'profil', description: 'Caractéristiques d’un profilé acier selon les tables SZS C5 (dimensions, masse kg/m, A, Iy, Wy, Iz, Wz…), masse totale pour une longueur, et résistances de section élastiques SIA 263 si l’acier est donné.',
    parameters: {type: 'object', required: ['profil'], properties: {
      profil: {type: 'string', description: 'Ex. "IPE 200", "HEB 160", "ROR 168.3x5", "RRW 100x100x5"'},
      longueur_m: {type: 'number', description: 'Longueur par pièce (m), pour la masse'}, quantite: {type: 'number', description: 'Nombre de pièces'},
      acier: {type: 'string', enum: ['S235', 'S275', 'S355', 'S460']},
    }}},
];
