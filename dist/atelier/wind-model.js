// Normalize the supplied normative tables, preserving signed alternatives and absent cells.
const WIND_TABLES = {};
for (const [id, legacy] of Object.entries(WIND)) {
  WIND_TABLES[id] = {
    name: legacy.name, page: legacy.page,
    zones: 'ABCDEFGHmno'.split(''),
    ratioRange: { h_over_d: legacy.ratio.slice(0, 2), b_over_d: [legacy.ratio[2], legacy.ratio[2]] },
    pitch: Number(id) < 33 ? 0 : 10,
    rows: legacy.rows.map((r, i) => ({
      angle: [0, 15, 45, 90][i],
      exterior: Object.fromEntries('ABCDEFGHmno'.split('').map((zone, j) => [zone, [r[0][j]]])),
      internal: { distributed: r[1], dominant: Object.fromEntries('ABCD'.split('').map((face, j) => [face, [r[2][j]]])) }
    })),
    peakExterior: -2
  };
}
Object.assign(WIND_TABLES, WIND_EXTRA);
const TABLE_IDS = Object.keys(WIND_TABLES).sort((a,b) => parseInt(a)-parseInt(b) || a.localeCompare(b));
function tableAngles(id) {
  if(!WIND_TABLES[id]&&specialWindTable(id))return [0];
  const t = WIND_TABLES[id];
  return [...new Set([...t.rows.map(r => r.angle), ...(t.specialLocalCases || []).map(r => r.angle)])].sort((a,b)=>a-b);
}
function normativeCases(id, angle, doorState = 'closed', opening = 'dominant', faces = ['A']) {
  const t = WIND_TABLES[id], row = t.rows.find(r => r.angle === Number(angle)), out = [];
  if (row) {
    for (const [zone, exteriors] of Object.entries(row.exterior)) {
      const local = /^[a-z]/.test(zone);
      let interiors;
      if (row.interiorByZone) {
        interiors = row.interiorByZone[zone]?.map(ci => ({ name: t.pairedLabels?.[zone] ? 'Faces ' + zone + ' / ' + t.pairedLabels[zone] : 'Configuration du tableau', ci, key:zone }));
        if (!interiors) interiors = [{ name: 'Pression extérieure seule', ci: null, key:zone }];
      } else if (doorState === 'closed') {
        interiors = row.internal.distributed.map(ci => ({ name: 'Bâtiment fermé · perméabilité répartie', ci, key:'alg' }));
      } else {
        const selected = opening === 'dominant' ? faces.slice(0,1) : faces;
        interiors = selected.flatMap(face => (row.internal.dominant[face] || []).map(ci => ({ name: 'Ouverture face ' + face, ci, key:face })));
      }
      for (const ce of exteriors) for (const interior of interiors) {
        out.push({ zone, ce, ci: interior.ci, case: interior.name, local, pairedZone: t.pairedLabels?.[zone] || null, angle: Number(angle), sourceRow:'row-'+Number(angle),interiorKey:interior.key, exteriorOnly: interior.ci === null });
      }
    }
  }
  for (const [i,s] of (t.specialLocalCases || []).entries()) {
    if (s.angle === Number(angle)) for (const ce of s.exterior) for (const ci of s.interior) out.push({ zone:s.zone, ce, ci, case:'Cas local distinct', local:true, angle:Number(angle),sourceRow:'local-'+i,interiorKey:s.zone, exteriorOnly:false });
  }
  return out;
}
function tableGeometry(id) {
  const t = WIND_TABLES[id];
  if (t.ratioRange) return t.ratioRange;
  if (t.ratio) return { h_over_d:[t.ratio[0]/t.ratio[2],t.ratio[0]/t.ratio[2]], b_over_d:[t.ratio[1]/t.ratio[2],t.ratio[1]/t.ratio[2]] };
  if (t.geometry?.h_over_d) return { h_over_d:[t.geometry.h_over_d,t.geometry.h_over_d], b_over_d:[t.geometry.b_over_d,t.geometry.b_over_d] };
  return null;
}
function geometryIssues(id, s) {
  const t = WIND_TABLES[id], issues = [], r = tableGeometry(id), tolerance = .02;
  if (r && (s.h/s.d < r.h_over_d[0]-tolerance || s.h/s.d > r.h_over_d[1]+tolerance || s.b/s.d < r.b_over_d[0]-tolerance || s.b/s.d > r.b_over_d[1]+tolerance)) {
    issues.push('Les rapports h/d et b/d diffèrent de ceux du cas type choisi.');
  }
  if (t.heightApprox && Math.abs(s.h-t.heightApprox) > .01) issues.push('Ce tableau est établi pour h = '+t.heightApprox+' m ; la hauteur saisie est différente. Aucune interpolation entre hauteurs n’est appliquée.');
  if (t.geometry?.h1_over_d1) {
    const g=t.geometry;
    if (![s.h1,s.d1,s.windPitch].every(Number.isFinite)||s.h1<=0||s.d1<=0) issues.push('Renseignez les dimensions h₁, d₁ et la pente de l’avant-toit.');
    else if (Math.abs(s.h1/s.d1-g.h1_over_d1)>.02 || s.h1/s.h<g.h1_over_h[0]-.005 || s.h1/s.h>g.h1_over_h[1]+.005 || s.windPitch<g.pitchRange[0] || s.windPitch>g.pitchRange[1]) issues.push('Les rapports h₁/d₁, h₁/h ou la pente ne correspondent pas aux conditions de cet avant-toit.');
  }
  return issues;
}
// Dimension proximity is a suggestion, never a conformity test or a calculation gate.
function windFamilyOf(id){
 const n=parseInt(id),t=WIND_TABLES[id];
 if(n===57)return 'overhang';if(n>=51&&n<=56)return 'canopy';if(n===50)return 'stand';if(n>=46&&n<=49)return 'open';
 if(n===42||n===43)return 'shed';if(n===40)return 'mono';if(n===41)return 'asym';if(n===44||n===45)return 'hip';
 if(n===31||n===32||n>=58)return 'flat';return 'gable'+(t.pitch??t.roofPitchDegrees);
}
function nearbyWindTables(s,limit=4){
 if(![s.b,s.d,s.h].every(v=>Number.isFinite(v)&&v>0))return [];
 const family=s.windFamily==='auto'?windFamilyOf(s.table):s.windFamily;
 const gap=(v,r)=>v<r[0]?Math.log(v/r[0]):v>r[1]?Math.log(v/r[1]):0;
 return TABLE_IDS.filter(id=>family==='all'||windFamilyOf(id)===family).map(id=>{
  const t=WIND_TABLES[id],g=tableGeometry(id);let score;
  if(g)score=Math.hypot(gap(s.h/s.d,g.h_over_d),gap(s.b/s.d,g.b_over_d));
  else if(t.geometry?.h1_over_d1&&s.h1>0&&s.d1>0)score=Math.abs(Math.log((s.h1/s.d1)/t.geometry.h1_over_d1));
  else score=100;
  return {id,score};
 }).sort((a,b)=>a.score-b.score||a.id.localeCompare(b.id)).slice(0,limit);
}
function windEnvelope(rows){
 return [...new Set(rows.map(r=>r.zone))].map(zone=>{
  const group=rows.filter(r=>r.zone===zone),net=group.filter(r=>Number.isFinite(r.p)),source=net.length?net:group;
  const value=r=>net.length?r.p:r.pe;
  const positive=source.filter(r=>value(r)>0).sort((a,b)=>value(b)-value(a));
  const negative=source.filter(r=>value(r)<0).sort((a,b)=>value(a)-value(b));
  const worst=[...source].sort((a,b)=>Math.abs(value(b))-Math.abs(value(a)))[0];
  return {zone,pressure:positive[0]||null,suction:negative[0]||null,worst,exteriorOnly:!net.length};
 });
}
function selectedWindCases(s,angle){
 const t=WIND_TABLES[s.table],rows=normativeCases(s.table,angle,s.doorState,s.opening,s.faces);
 if(s.includeCpi!==false||t.openStructure)return rows;
 const unique=new Map();
 for(const r of rows){const changed={...r,ciSource:r.ci,ci:0,cpiExcluded:true,case:r.case+' · cₚᵢ écarté'};unique.set([r.zone,r.ce,r.angle,r.case].join('|'),changed)}
 return [...unique.values()];
}

function windSurfaceGroup(r,table=state.table){const n=parseInt(table);return r.zone==='o'?'o':['m','n'].includes(r.zone)?'mn':n>=50&&n<=57?'roof':/^[ABCD](?:\d+)?$/.test(r.zone)?'facade':/^[A-Z]/.test(r.zone)?'roof':'other'}
function windGroupExtremes(rows){const result={};for(const group of ['facade','roof','o','mn']){const source=rows.filter(r=>windSurfaceGroup(r)===group&&Number.isFinite(r.p));result[group]={pressure:source.filter(r=>r.p>0).sort((a,b)=>b.p-a.p)[0]||null,suction:source.filter(r=>r.p<0).sort((a,b)=>a.p-b.p)[0]||null}}return result}
function windProfileDetails(z,terrain){const effective=terrain==='IV'&&z>30?'III':terrain,[zg,alpha,zmin]={II:[300,.16,5],IIa:[380,.19,5],III:[450,.23,5],IV:[526,.3,10]}[effective];return {effective,zg,alpha,zmin,z:Math.max(z,zmin),ch:profile(z,terrain)}}
