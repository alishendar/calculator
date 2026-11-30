const units=[
 [/(?:kN\/m[²2]|kPa)/i,'Cette valeur est une force répartie sur une surface. Multiplie-la par la surface concernée en m² pour retrouver une force en kN.'],
 [/kN\/m(?![²2a-z])/i,'Cette valeur est une force par mètre de longueur. Pour une intensité constante, multiplie-la par la longueur chargée en mètres pour obtenir la force totale en kN.'],
 [/kg\/m²/i,'Cette valeur décrit une masse par surface. Multiplie par la surface nette en m² pour obtenir la masse de la pièce en kg.'],
 [/kg\/m³/i,'Cette valeur décrit une masse par volume. Multiplie par le volume en m³ pour retrouver la masse en kg.'],
 [/kN[·. ]?m\b/i,'Le moment associe une force à un bras de levier. 1 kN·m correspond à 1 000 000 N·mm. Vérifie le sens de rotation autour de l’axe indiqué.'],
 [/MPa|N\/mm²/i,'1 MPa vaut 1 N/mm². Pour comparer deux contraintes ou une contrainte et une résistance, exprime-les dans la même unité et pour le même mode de sollicitation.'],
 [/\bkN\b/i,'1 kN vaut 1 000 N. Lis le sens de l’axe et détermine si la fiche attend une composante signée, une intensité ou une résultante.'],
 [/mm⁴|cm⁴/,'Les unités de quatrième puissance apparaissent dans les propriétés de flexion et de torsion. 1 cm⁴ vaut 10 000 mm⁴.'],
 [/mm³|cm³/,'1 cm³ vaut 1 000 mm³. Pour un module de section, vérifie aussi l’axe et le côté de la fibre étudiée.'],
 [/mm²|cm²/,'Il s’agit d’une surface. 1 cm² vaut 100 mm². Distingue l’aire brute de l’aire efficace si la section comporte des trous ou des parties inactives.'],
 [/\bmm\b|\bcm\b/,'Une longueur de 0,25 m correspond à 25 cm ou 250 mm. Convertis la cote du plan dans l’unité du champ avant de la saisir.'],
 [/°|degrés/,'Repère la direction prise pour zéro et le sens positif sur la vue avant de mesurer l’angle.'],
];
export const fieldSelector='input:not([type="hidden"],[type="button"],[type="submit"],[type="reset"],[type="image"]),select,textarea,[contenteditable="true"],[role="slider"],[role="combobox"],[role="switch"],[role="checkbox"],[role="radio"],[role="spinbutton"]';
export const actionSelector='button,a[href],summary,[role="button"],[role="tab"],[role="menuitem"],input[type="button"],input[type="submit"],input[type="reset"],input[type="image"]';
export const isAction=control=>control.matches?.(actionSelector)??false;
const workflows=[
 [/atelier-poutres/,'Dans la poutre, repère les appuis et la zone chargée. Lis les réactions, puis les efforts à la coupe déterminante pour le même cas. Pour la stabilité, délimite aussi le tronçon entre maintiens.'],
 [/atelier-ventile|facade-ventilee/,'Suis la charge du revêtement aux filières puis aux consoles. Contrôle la surface attribuée à chaque pièce, la continuité des raccords et les points qui reprennent le poids vertical.'],
 [/panneaux-sandwich/,'Retrouve le panneau, le nombre de travées et le sens du vent dans la table de résistance. Compare ensuite U et les largeurs de contact disponibles aux valeurs demandées.'],
 [/garde-corps/,'Suis l’effort de la main courante vers les poteaux et leurs pieds. Compare les réactions aux appuis à la charge totale et lis la flèche sous le cas de service correspondant.'],
 [/acrotere|toles-baionnettes/,'Sur le dessin, retrouve la même face, la même rangée et le même axe de fixation que sur le plan. Dans les résultats, distingue les efforts aux fixations, la contrainte en MPa et le déplacement en mm.'],
 [/sous-constructions|calcul-angle|calcul-facade|marquises/,'Suis la charge depuis la surface exposée jusqu’aux profilés et aux attaches. Garde le même repère et le même cas pour comparer l’effort solliciteur à la résistance de la pièce.'],
 [/assemblages-|vis-tole|ancrages/,'Identifie chaque pièce traversée, la fixation et la direction de l’effort. Relis les distances aux bords et les résistances du montage exact avant d’interpréter le taux d’utilisation.'],
 [/atelier-bois/,'Vérifie le produit, le sens des fibres et les conditions de service. Relis ensuite séparément la résistance de calcul et la déformation sous charges maintenues.'],
 [/controle-vitrages/,'Repère les appuis du vitrage et le sens de la charge. Relis la composition feuille par feuille, le cas associé et le critère utilisé pour chaque résultat.'],
 [/tolerances-mouvements/,'Trace les deux pièces qui bougent l’une par rapport à l’autre. Compare le mouvement cumulé dans chaque sens avec le jeu disponible au montage.'],
 [/physique-batiment/,'Reconstitue la paroi de l’extérieur vers l’intérieur. Distingue les transferts surfaciques et les jonctions linéiques, puis vérifie les unités des contributions au résultat.'],
 [/compatibilite-materiaux/,'Identifie les matériaux réellement en contact, leur finition et le milieu d’exposition. Relis les conditions associées à la compatibilité du couple dans ce détail.'],
 [/transport|levage|stockage/,'Repère la pièce dans sa position réelle de manutention ou de stockage. Vérifie la masse, les points de reprise, les distances disponibles et le cas le plus exigeant du trajet.'],
 [/pose-elements|concept-montage/,'Replace la pièce et les moyens de pose dans leur phase de montage. Vérifie l’espace disponible et les accès avant de passer à la phase suivante.'],
 [/controle-metre/,'Vérifie d’abord l’échelle avec une cote connue du plan. Repère ensuite les limites de chaque surface ou la longueur mesurée et contrôle le total dans la bonne unité.'],
 [/profile-studio|profils/,'Repère les axes locaux, le contour et l’unité du profilé. Compare aire, inerties et modules de section avec le catalogue dans le même repère.'],
 [/actions|\/atelier\//,'Pars de la situation du bâtiment et du sens de l’action. Repère la valeur caractéristique et sa zone, puis retrouve cette même action dans le cas de charge de l’élément.'],
 [/documents-manquants|pv-seances|taches|approbations/,'Retrouve la fiche par son projet et son destinataire. Distingue l’échéance prévue de la date de l’action réellement effectuée et conserve le justificatif du dernier échange.']
];
export function workflowFor(control){
 const location=control.ownerDocument?.location;
 return location&&workflows.find(([pattern])=>pattern.test(location.pathname+location.hash))?.[1];
}
export function contextFor(control){
 const row=control.closest?.('tr'),group=control.closest?.('fieldset,section,article,dialog,form,.card,.panel');
 const heading=group?.querySelector('legend,h2,h3,h4')?.textContent.trim();
 const rowName=row?.querySelector('th[scope="row"],td:first-child strong')?.textContent.trim();
 return [...new Set([heading,rowName].filter(Boolean))].join(' · ');
}
export function nearbyAdvice(control){
 const doc=control.ownerDocument;
 if(!doc)return [];
 const notes=(control.getAttribute('aria-describedby')??'').split(/\s+/).map(id=>doc.getElementById(id));
 let scope=control.parentElement;
 const selector=':scope > .hint,:scope > .help,:scope > .studyFoot,:scope > small,:scope > .field-note,:scope > .muted';
 for(let depth=0;scope&&depth<4;depth++,scope=scope.parentElement){
  const local=scope.querySelectorAll(selector);
  if(local.length){notes.push(...local);break;}
  if(scope.matches('section,fieldset,dialog,form,body'))break;
 }
 return [...new Set(notes.filter(node=>node&&!node.contains(control)&&!node.closest('[hidden]')&&node.getClientRects().length).map(node=>node.textContent.trim()).filter(Boolean))].slice(0,3);
}
const buttonFallback=(control,name,section)=>{
 if(control.matches?.('summary'))return ['Cette rubrique permet de consulter les détails de « '+name+' ».','Déplie le titre pour lire les hypothèses, les lignes de calcul ou les valeurs associées. Clique à nouveau pour replier la rubrique.','Ouvrir le détail change uniquement la quantité d’informations affichée.'];
 if(control.closest?.('th'))return ['Cet en-tête commande le classement de la liste selon « '+name+' ».','Lis le contenu de cette colonne pour repérer la fiche à consulter.','Le tri modifie l’ordre de lecture des lignes.'];
 if(control.matches?.('a[href],[role="tab"]')||control.closest?.('nav,aside,[role="tablist"]'))return ['Cette commande ouvre « '+name+' ».','Utilise le titre de destination pour repérer l’étape du projet ou la fiche concernée.','La navigation détermine les données présentées dans la vue.'];
 const description=control.getAttribute?.('title');
 return [description&&description!==name?description:'Cette commande agit sur « '+name+' »'+(section?' dans « '+section+' ».':'.'),'Vérifie la ligne ou l’objet sélectionné avant de l’utiliser.','Observe le retour de la rubrique après activation. Le titre de la vue, la sélection ou le message de confirmation permet de retrouver l’objet concerné.'];
};
export function contextLesson(control,name,section,action){
 if(action)return buttonFallback(control,name,section);
 const place=section?' dans « '+section+' »':' dans cette fiche';
 const type=control.type;
 if(type==='file')return ['Ce champ associe un document à l’objet étudié'+place+'.','Choisis une pièce identifiable par son repère et sa révision. Pour une capture de calcul, inclus la légende, les unités et le cas représenté.','La pièce jointe permet au lecteur de retrouver la source et les conditions de la donnée documentée.'];
 if(type==='date'||type==='time')return ['Cette saisie date l’événement « '+name+' »'+place+'.','Distingue la date prévue de la date réelle. Pour une action déjà effectuée, reprends la date du courriel ou du justificatif.','La chronologie permet de suivre l’avancement de cette fiche et de relire dans quel ordre les événements ont eu lieu.'];
 if(control.readOnly)return ['Cette valeur provient des données reprises ou calculées dans la fiche.','Repère la source indiquée à proximité et vérifie ses unités. Compare le résultat avec le plan ou la fiche d’origine.','Pour faire évoluer cette valeur, il faut agir sur la donnée dont elle dépend.'];
 if(control.tagName==='SELECT')return ['« '+name+' » fixe la variante utilisée'+place+'.','Identifie la configuration qui figure sur le plan ou la fiche. Les possibilités disponibles et la sélection active figurent ci-dessous.','Vérifie ensuite les rubriques qui apparaissent pour cette variante et les données qu’elles reprennent.'];
 if(type==='checkbox'||type==='radio')return ['Cette option déclare si la condition « '+name+' » s’applique'+place+'.','Lis la condition en entier et vérifie-la sur le détail ou le document correspondant avant de la retenir.','La fiche utilise l’état coché pour identifier la configuration ou la vérification demandée.'];
 if(type==='number'||type==='range')return ['« '+name+' » est la grandeur réglée'+place+'.','Relève la valeur pour le même objet et la même convention. Lis les unités et les bornes indiquées. Une valeur vide et une valeur nulle peuvent avoir des significations différentes.','Contrôle la valeur reprise dans la rubrique après la saisie. Compare une variation à la fois pour identifier le résultat sensible à ce paramètre.'];
 return ['Ce champ consigne « '+name+' »'+place+'.','Reprends la désignation ou le renseignement du dossier. Pour une hypothèse, indique aussi l’élément concerné et la référence qui permet de la retrouver.','Cette information permet de distinguer cette fiche et de relire les données dans leur contexte.'];
}
export function unitNote(label){return units.find(([pattern])=>pattern.test(label))?.[1];}

