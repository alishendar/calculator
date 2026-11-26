import {toolTranslations} from './i18n-tools.mjs';
import {technicalGlossary} from './i18n-glossary.mjs';
import './atelier/locales.js';
import {extraTranslations} from './i18n-extra.mjs';
import {workspaceTranslations} from './i18n-workspaces.mjs';
let embeddedLanguage=new URLSearchParams(globalThis.location?.search??'').get('lang');
const lang=()=>{
 if(embeddedLanguage)return embeddedLanguage;
 try{return localStorage.getItem('sottas-language')??'fr';}catch{return 'fr';}
};
export function setEmbeddedLanguage(value){
 if(['fr','de','es','en'].includes(value)){embeddedLanguage=value;window.dispatchEvent(new Event('sottas-locale-change'));}
}
const languages={fr:0,de:1,es:2,en:3};
const manuals={
 'calcul-facade':[
 'Choisis l’élément et ses profilés. Sélectionne les actions SIA, définis les cas ELU et ELS, puis vérifie la répartition des charges. Le solveur calcule les réactions, les efforts et les déplacements de l’ossature. Examine les contrôles des profils et les appuis avant d’attester le rapport.',
 'Wähle das Fassadenelement und seine Profile. Wähle SIA-Einwirkungen und definiere GZT- und GZG-Kombinationen. Prüfe die Lastverteilung, Auflagerreaktionen, Schnittgrössen und Verformungen des Stabmodells. Bestätige danach die Prüfung.',
 'Selecciona el elemento y sus perfiles. Elige las acciones SIA, define los casos ELU y ELS y revisa el reparto de cargas. El modelo de barras calcula reacciones, esfuerzos y desplazamientos. Revisa los perfiles y apoyos antes de confirmar el informe.',
 'Select the façade element and its sections. Choose the SIA actions and define ULS and SLS cases. Review load distribution, reactions, internal forces and displacements from the frame model. Check sections and supports before attesting the report.'],
 'atelier-ventile':[
 'Définis le revêtement, les filières, la trame et les consoles. Vérifie les valeurs de vent transmises du projet. Le modèle distribue les charges vers les filières et consoles, puis affiche les efforts ELU et les flèches ELS. Vérifie les liaisons et les hypothèses de maintien.',
 'Definiere Bekleidung, Tragprofile, Raster und Konsolen. Prüfe die Windwerte des Projekts. Das Modell verteilt die Lasten auf Profile und Konsolen und zeigt Schnittgrössen und Durchbiegungen. Prüfe Anschlüsse und Halterungen.',
 'Define revestimiento, perfiles, retícula y ménsulas. Comprueba los valores de viento del proyecto. El modelo reparte las cargas y muestra esfuerzos ELU y flechas ELS. Revisa las uniones y las condiciones de sujeción.',
 'Define cladding, rails, grid and brackets. Check the project wind values. The model distributes loads to rails and brackets and shows ULS forces and SLS deflections. Review connections and restraint assumptions.'],
 'atelier-poutres':[
 'Saisis la portée, la section, le matériau et les appuis. Entre les actions caractéristiques et leurs positions, puis compose les cas ELU et ELS. Vérifie la vue 3D et choisis le cas à contrôler. Le solveur calcule les efforts et les déformations au premier ordre. Renseigne séparément les longueurs et maintiens pour la stabilité.',
 'Gib Spannweite, Querschnitt, Material und Auflager ein. Erfasse charakteristische Lasten und ihre Positionen und bilde GZT- und GZG-Kombinationen. Prüfe die 3D-Ansicht. Die Berechnung erster Ordnung liefert Schnittgrössen und Verformungen. Definiere Halterungen und wirksame Längen separat.',
 'Introduce luz, sección, material y apoyos. Añade las acciones características con sus posiciones y combina los casos ELU y ELS. Revisa el modelo 3D. El cálculo de primer orden proporciona esfuerzos y deformaciones. Define por separado las longitudes y sujeciones para estabilidad.',
 'Enter the span, section, material and supports. Enter characteristic actions and positions, then build ULS and SLS cases. Check the 3D model. The first-order solver gives internal forces and deflections. Enter effective lengths and restraints separately for stability checks.'],
 'calcul-angle':[
 'Vérifie les deux faces, l’angle, les profilés et les appuis. Définis les cas et les charges dans les axes globaux. Examine les réactions et les efforts du modèle 3D pour chaque cas. Le poids propre affiché dans la géométrie est à reporter dans les charges.',
 'Prüfe beide Seiten, Winkel, Profile und Auflager. Definiere Lastfälle und Lasten in globalen Achsen. Prüfe Auflagerreaktionen und Schnittgrössen je Fall. Übertrage das in der Geometrie ausgewiesene Eigengewicht in die Lasten.',
 'Revisa las dos caras, el ángulo, los perfiles y los apoyos. Define casos y cargas en ejes globales. Revisa las reacciones y esfuerzos por caso. Introduce en las cargas el peso propio mostrado en la geometría.',
 'Review both faces, the angle, sections and supports. Define cases and loads in global axes. Review 3D reactions and internal forces for each case. Enter the self-weight shown in the geometry as a load.'],
 'assemblages-visses':[
 'Définis les plaques, les vis métriques, les trous et la trame. Sélectionne les actions et documente les cas ELU / ELS. Saisis les efforts déterminants déjà calculés pour chaque cas. Le plan montre la répartition par vis et les chemins de rupture calculés. Vérifie les contrôles à compléter avant d’imprimer.',
 'Definiere Bleche, metrische Schrauben, Löcher und Raster. Wähle die Einwirkungen und dokumentiere GZT-/GZG-Lastfälle. Gib die bereits ermittelten Bemessungskräfte ein. Der Plan zeigt die Schraubenkräfte und berechneten Bruchpfade. Prüfe offene Nachweise vor dem Druck.',
 'Define chapas, tornillos métricos, agujeros y retícula. Selecciona acciones y documenta los casos ELU/ELS. Introduce los esfuerzos de cálculo de cada caso. El plano muestra la distribución por tornillo y los recorridos de rotura calculados. Revisa las comprobaciones pendientes.',
 'Define plates, metric bolts, holes and the bolt pattern. Select actions and document ULS/SLS cases. Enter the governing design forces for each case. The plan shows bolt forces and calculated failure paths. Review outstanding checks before printing.'],
 'actions':[
 'Définis le site, la géométrie du bâtiment et l’usage. Examine les actions caractéristiques et conserve les cas pertinents pour le projet. Les combinaisons sont définies ensuite dans l’outil de calcul concerné.',
 'Definiere Standort, Gebäudegeometrie und Nutzung. Prüfe die charakteristischen Einwirkungen und wähle die massgebenden Fälle. Kombiniere diese im jeweiligen Berechnungswerkzeug.',
 'Define el emplazamiento, la geometría y el uso. Revisa las acciones características y selecciona los casos pertinentes. Combínalos después en la herramienta correspondiente.',
 'Define the site, building geometry and use. Review characteristic actions and retain the relevant cases. Combine them in the relevant calculation tool.']
};
manuals.profils=[
 'Choisis un profilé ou mesure son contour à partir d’une coupe. Renseigne les dimensions, le matériau et l’échelle avant de lire les propriétés de section. Compare les résultats au catalogue ou au plan et vérifie les hypothèses du rapport.',
 'Wähle ein Profil oder erfasse seine Kontur aus einem Schnitt. Gib Abmessungen, Werkstoff und Massstab ein, bevor du die Querschnittswerte abliest. Vergleiche mit Katalog oder Plan.',
 'Selecciona un perfil o mide su contorno a partir de una sección. Introduce dimensiones, material y escala antes de consultar sus propiedades. Compara los valores con el catálogo o el plano.',
 'Select a section or trace its outline from a drawing. Enter dimensions, material and scale before reviewing section properties. Compare the values with the catalogue or drawing.'
];
const technical=[
 'Décris la situation et les fixations, sélectionne les actions et définis les cas. Associe chaque résultat importé au cas analysé. Compare les contraintes saisies à la résistance lorsqu’elle est renseignée. Joins les justificatifs et vérifie la fiche avant impression.',
 'Beschreibe Situation und Befestigungen, wähle Einwirkungen und definiere Lastfälle. Ordne importierte Ergebnisse dem Lastfall zu. Vergleiche Spannungen mit dem angegebenen Widerstand und füge Nachweise vor dem Druck bei.',
 'Describe la situación y las fijaciones, selecciona acciones y define casos. Asocia cada resultado importado con su caso. Compara las tensiones con la resistencia indicada y adjunta los justificantes antes de imprimir.',
 'Describe the situation and fixings, select actions and define cases. Link imported results to their cases. Compare entered stresses with the specified resistance and attach supporting evidence before printing.'
];
manuals['sous-constructions']=technical;manuals.acroteres=technical;
export function mountToolManual(root,tool){
 const content=manuals[tool];
 if(!content||root.querySelector('[data-tool-manual]'))return;
 const index=languages[lang()]??0;
 const title=['Mode d’emploi','Anleitung','Guía de uso','User guide'][index];
 const section=document.createElement('details');
 section.dataset.toolManual='';
 section.className='panel tool-manual';
 const summary=document.createElement('summary');
 summary.textContent=title;
 const paragraph=document.createElement('p');
 paragraph.textContent=content[index];
 section.append(summary,paragraph);
 root.prepend(section);
}

const rows=[
 ['Nom de l’affaire','Projektname','Nombre del proyecto','Project name'],["Nom de l'affaire",'Projektname','Nombre del proyecto','Project name'],
 ["N° d'affaire",'Projektnummer','N.º de proyecto','Project number'],['Révision','Revision','Revisión','Revision'],
 ['Adresse du chantier','Baustellenadresse','Dirección de obra','Site address'],['Localité','Ort','Localidad','Location'],
 ["Maître d'ouvrage",'Bauherrschaft','Promotor','Client'],['Ingénieur / bureau','Ingenieur / Büro','Ingeniero / oficina','Engineer / office'],
 ["Auteur de l'étude",'Verfasser','Autor del estudio','Author'],['Fiche d’affaire','Projektblatt','Ficha de proyecto','Project sheet'],
 ['Plans et annexes','Pläne und Anhänge','Planos y anexos','Plans and appendices'],['Contrôle de plausibilité','Plausibilitätsprüfung','Control de plausibilidad','Plausibility check'],
 ['Enregistrer l’attestation','Bestätigung speichern','Guardar declaración','Save attestation'],['Attestation enregistrée.','Bestätigung gespeichert.','Declaración guardada.','Attestation saved.'],
 ['Situation générale','Allgemeine Situation','Situación general','General situation'],['Situation initiale','Ausgangssituation','Situación inicial','Initial situation'],
 ['Actions SIA','SIA-Einwirkungen','Acciones SIA','SIA actions'],['Action SIA 261','Einwirkungen SIA 261','Acciones SIA 261','SIA 261 actions'],
 ['Cas de charge ELU / ELS','Lastfälle GZT / GZG','Casos de carga ELU / ELS','ULS / SLS load cases'],
 ['Analyse et résultats','Auswertung und Ergebnisse','Análisis y resultados','Analysis and results'],['Conclusion','Schlussfolgerung','Conclusión','Conclusion'],
 ['Assemblages vissés','Schraubverbindungen','Uniones atornilladas','Bolted connections'],['Géométrie et visserie','Geometrie und Schrauben','Geometría y tornillería','Geometry and bolts'],
 ['Ancrage béton','Betonverankerung','Anclaje en hormigón','Concrete anchorage'],
 ['Imprimer le rapport','Bericht drucken','Imprimir informe','Print report'],['Imprimer la note de calcul','Berechnungsbericht drucken','Imprimir memoria de cálculo','Print calculation report'],
 ['Données générales de la barre','Allgemeine Stabdaten','Datos generales de la barra','General beam data'],
 ['Stabilité','Stabilität','Estabilidad','Stability'],
 ['J’ai pris connaissance du fait que ce calcul est automatisé et que ses résultats peuvent comporter des erreurs.','Ich habe zur Kenntnis genommen, dass diese Berechnung automatisiert ist und die Ergebnisse Fehler enthalten können.','Sé que este cálculo está automatizado y que sus resultados pueden contener errores.','I understand that this calculation is automated and its results may contain errors.'],
 ['J’ai vérifié les données, les hypothèses et les résultats par des contrôles de plausibilité indépendants de l’outil.','Ich habe Daten, Annahmen und Ergebnisse unabhängig vom Werkzeug auf Plausibilität geprüft.','He verificado los datos, las hipótesis y los resultados mediante controles de plausibilidad independientes.','I have independently checked the plausibility of the inputs, assumptions and results.'],
 ['J’assume la responsabilité de ce calcul et de l’utilisation de ses résultats.','Ich übernehme die Verantwortung für diese Berechnung und die Verwendung ihrer Ergebnisse.','Asumo la responsabilidad de este cálculo y del uso de sus resultados.','I take responsibility for this calculation and the use of its results.']
];
const normalize=s=>s.normalize('NFC').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim().toLocaleLowerCase('fr');
const labels=new Map([...(globalThis.window?.sottasActionLocaleRows??[]),...rows,...workspaceTranslations,...extraTranslations,...(globalThis.window?.sottasSiteLocaleRows??[]),...toolTranslations].map(row=>[normalize(row[0]),row]));
const glossary=new Map(technicalGlossary.map(([fr,de,en])=>[normalize(fr),{de,en}]));
const additional=new Map();
const pending=new Map();
export function loadInterfaceLanguage(language){
 if(!['de','en','es'].includes(language))return Promise.resolve();
 if(!pending.has(language)){
  pending.set(language,fetch(new URL('./locales/'+language+'.json',import.meta.url)).then(response=>{
   if(!response.ok)throw Error('Catalogue '+language);
   return response.json();
  }).then(rows=>additional.set(language,new Map(Object.entries(rows).map(([key,value])=>[normalize(key),value])))).catch(()=>{pending.delete(language);}));
 }
 return pending.get(language);
}
const numberedLabels=[
 [/^(\d+) tronçon\(s\) sans données$/i,['$1 Streckenabschnitte ohne Daten','$1 tramos sin datos','$1 road sections without data']],
 [/^(\d+) \/ voyage$/i,['$1 je Fahrt','$1 por viaje','$1 per trip']],
 [/^Affaire (.+)$/i,['Auftrag $1','Expediente $1','Job $1']],
 [/^Révision (.+)$/i,['Revision $1','Revisión $1','Revision $1']],
 [/^plateau ([-–.,\d]+ m)$/i,['Ladefläche $1','plataforma $1','deck $1']],
 [/^porte-à-faux ([-–.,\d]+ m)$/i,['Überhang $1','voladizo $1','overhang $1']],
 [/^plateau allongé à ([-–.,\d]+ m)$/i,['Ladefläche ausgezogen auf $1','plataforma extendida a $1','deck extended to $1']],
 [/^CU ([.,\d]+ t)$/i,['Nutzlast $1','carga útil $1','payload $1']],
 [/^Pièce trop longue \(plateau ([.,\d]+ m) \+ porte-à-faux ([.,\d]+ m)\)$/i,['Bauteil zu lang (Ladefläche $1 + Überhang $2)','Pieza demasiado larga (plataforma $1 + voladizo $2)','Component too long (deck $1 + overhang $2)']],
 [/^Voir la page (\d+)$/i,['Seite $1 ansehen','Ver página $1','View page $1']],
 [/^Annexe (\d+)$/i,['Anhang $1','Anexo $1','Annex $1']],
 [/^Plaque (\d+)$/i,['Blech $1','Chapa $1','Plate $1']],
 [/^Vis (\d+)$/i,['Schraube $1','Tornillo $1','Screw $1']],
 [/^Rivet (\d+)$/i,['Niet $1','Remache $1','Rivet $1']]
];
export const currentLanguage=()=>Object.hasOwn(languages,lang())?lang():'fr';
export function translatedLabel(text,language=currentLanguage()){
 const index=languages[language]??0;
 if(!index||!text?.trim())return text;
 const direct=value=>{
  const key=normalize(value);
  const known=labels.get(key)?.[index];
  if(known)return known;
  for(const [pattern,translations] of numberedLabels){
   if(pattern.test(value))return value.replace(pattern,translations[index-1]);
  }
  return glossary.get(key)?.[language]??additional.get(language)?.get(key);
 };
 return text.replace(/^(\s*)(.*?)(\s*)$/s,(_,before,source,after)=>{
  const icon=source.match(/^([↗⤢✕📄]+\s*)(.+)$/u);
  if(icon&&direct(icon[2]))return before+icon[1]+direct(icon[2])+after;
  const number=source.match(/^(\d+(?:\.\d+)*\.\s+)(.*)$/);
  const value=number?.[2]??source;
  const exact=direct(value);
  if(exact)return before+(number?.[1]??'')+exact+after;
  const withUnit=value.match(/^(.+?)(\s*\((?:mm|cm|m|mm²|m²|kg|t|kN|kN·m|MPa)\))$/);
  if(withUnit&&direct(withUnit[1]))return before+(number?.[1]??'')+direct(withUnit[1])+withUnit[2]+after;
  const label=value.match(/^(.+?)(\s+·\s+.*)$/s);
  if(label){
   const parts=value.split(/(\s+·\s+)/);
   return before+(number?.[1]??'')+parts.map(part=>part.trim()==='·'?part:translatedLabel(part,language)).join('')+after;
  }
  const count=value.match(/^(.+?)(\s*\(\d+\))$/);
  if(count&&direct(count[1]))return before+direct(count[1])+count[2]+after;
  const suffix=value.match(/^(.+?)(\s+[-+]?\d[\d.,'’ ]*(?:%|°|mm|cm|m|m²|mm²|kN|MPa)?[.!:]?)$/);
  if(suffix&&direct(suffix[1]))return before+(number?.[1]??'')+direct(suffix[1])+suffix[2]+after;
  return text;
 });
}

const attrs=['aria-label','aria-description','title','placeholder','alt','data-ph'];
const safe=element=>element&&!element.closest('script,style,textarea,code,[data-no-translate],[translate=no],[contenteditable],.user-content,.leaflet-container,#project,.report-cover-data');
const elementsFor=root=>[...(root.nodeType===1?[root]:[]),...root.querySelectorAll(attrs.map(key=>'['+key+']').join(','))];
export function localizeReport(root,language=currentLanguage()){
 if(language==='fr'||!root)return;
 for(const el of elementsFor(root))if(safe(el))for(const key of attrs){
  const value=el.getAttribute(key);
  if(value)el.setAttribute(key,translatedLabel(value,language));
 }
 const tree=root.ownerDocument.createTreeWalker(root,4);
 while(tree.nextNode())if(safe(tree.currentNode.parentElement))tree.currentNode.nodeValue=translatedLabel(tree.currentNode.nodeValue,language);
}

const nativeModels=new Map();
const nativeResults=new Map();
export async function enableLocalTranslation(language=currentLanguage(),download=false){
 if(language==='fr'||!globalThis.Translator)return false;
 const previous=nativeModels.get(language);
 if(previous)return Boolean(await previous);
 const options={sourceLanguage:'fr',targetLanguage:language};
 const pending=(async()=>{
  try{
   const status=await globalThis.Translator.availability(options);
   if(status!=='available'&&!(download&&['downloadable','downloading'].includes(status)))return null;
   return await globalThis.Translator.create(options);
  }catch{return null;}
 })();
 nativeModels.set(language,pending);
 if(!await pending){nativeModels.delete(language);return false;}
 const event=()=>new Event('sottas-locale-change');
 window.dispatchEvent(event());
 for(const frame of document.querySelectorAll('iframe')){
  try{frame.contentWindow.dispatchEvent(event());}catch{}
 }
 return true;
}
async function localTranslation(text,language){
 const model=await nativeModels.get(language);
 if(!model)return text;
 const key=language+'\n'+text;
 if(!nativeResults.has(key)){
  if(nativeResults.size>=2000)nativeResults.delete(nativeResults.keys().next().value);
  nativeResults.set(key,model.translate(text).catch(()=>text));
 }
 return nativeResults.get(key);
}
if(globalThis.window)window.sottasTranslateInterface=localTranslation;

export function preferredReportLanguage(){
 try{return localStorage.getItem('sottas-report-language')||currentLanguage();}catch{return currentLanguage();}
}
const languageFor=el=>el?.closest('.rpage,#cut-print')?preferredReportLanguage():currentLanguage();
export function localizeTool(root){
 if(!root)return;
 const originals=new WeakMap(),attributes=new WeakMap();
 const translate=node=>{
  if(!safe(node.parentElement))return;
  const current=node.nodeValue,previous=originals.get(node),source=previous?.value===current?previous.source:current;
  const key=source.trim();
  if(!key)return;
  const language=languageFor(node.parentElement),label=translatedLabel(key,language);
  if(label===key&&!previous&&lang()==='fr')return;
  if(label===key&&lang()!=='fr'&&/[a-zÀ-ÿ]{3}/i.test(key)&&
   node.parentElement.closest('button,legend,label,summary,caption,th,h1,h2,h3,h4,dt,[role="status"],[role="alert"]')&&
   !node.parentElement.closest('a,strong,option,select,svg,[data-case-name],.report-cover-data')){
   const translator=window.parent===window?localTranslation:(()=>{try{return window.parent.sottasTranslateInterface??localTranslation;}catch{return localTranslation;}})();
   translator(key,language).then(result=>{
    if(!result||result===key||languageFor(node.parentElement)!==language||node.nodeValue!==current||!node.isConnected)return;
    const value=source.replace(key,()=>result);
    originals.set(node,{source,value});node.nodeValue=value;
   }).catch(()=>{});
  }
  const option=node.parentElement?.closest('option');
  if(option&&!option.hasAttribute('value'))option.value=source.trim();
  const value=source.replace(key,()=>label);
  if(current!==value)node.nodeValue=value;
  originals.set(node,{source,value});
 };
 const translateAttributes=el=>{
  if(!safe(el))return;
  const saved=attributes.get(el)??{};
  for(const key of attrs){
   const current=el.getAttribute(key);
   if(!current)continue;
   const source=saved[key]?.value===current?saved[key].source:current,value=translatedLabel(source,languageFor(el));
   if(value!==current)el.setAttribute(key,value);
   saved[key]={source,value};
  }
  attributes.set(el,saved);
 };
 const walk=node=>{
  if(node.nodeType===Node.TEXT_NODE){translate(node);return;}
  if(![1,11].includes(node.nodeType))return;
  if(node.nodeType===1)translateAttributes(node);
  node.querySelectorAll(attrs.map(key=>'['+key+']').join(',')).forEach(translateAttributes);
  const tree=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
  while(tree.nextNode())translate(tree.currentNode);
 };
 const watch=()=>observer.observe(root,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:attrs});
 const observer=new MutationObserver(records=>{
  observer.disconnect();
  for(const record of records){
   if(record.type==='characterData')translate(record.target);
   else if(record.type==='attributes')translateAttributes(record.target);
   else for(const node of record.addedNodes)walk(node);
  }
  watch();
 });
 const update=()=>{observer.disconnect();root.ownerDocument.documentElement.lang=lang();walk(root);watch();};
 update();
 if(window.parent===window)enableLocalTranslation();
 const onStorage=event=>{if(event.key==='sottas-language'){embeddedLanguage=null;update();}};
 window.addEventListener('storage',onStorage);
 window.addEventListener('sottas-locale-change',update);
 return ()=>{observer.disconnect();window.removeEventListener('storage',onStorage);window.removeEventListener('sottas-locale-change',update);};
}
