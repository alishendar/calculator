const guides={
 accueil:['SOTTAS Engineering',
  [['Préparer une affaire','Crée ou sélectionne le projet actif. Renseigne son identification et règle les unités avant de créer les éléments. Les outils reprennent le projet actif et, selon la page, l’élément sélectionné.'],
   ['Organiser une étude','Définis d’abord les actions et la géométrie. Affecte les profilés et remplissages depuis le catalogue du projet. Ouvre ensuite le calcul correspondant au type d’élément.'],
   ['Retrouver et transmettre','Retrouve les calculs attestés sur l’accueil. Ajoute les annexes dans l’outil concerné, puis ouvre la dernière étape de contrôle de plausibilité pour imprimer le rapport.']],
  [['Chaîne de calcul','Le projet fournit le contexte et les données communes. Chaque moteur travaille sur ses propres entrées, appuis et hypothèses. Le choix du projet ne lance pas automatiquement tous ses calculs.'],
   ['Lecture d’un rapport','La garde reprend la fiche d’affaire. Le suivi des versions décrit les modifications connues. Le sommaire renvoie aux sections du rapport.']]],
 projet:['Informations du projet',
  [['Identifier le projet','Saisis le numéro, le nom, l’adresse et la localité. Renseigne le maître d’ouvrage, le bureau d’ingénieurs et l’auteur pour identifier la note transmise. Enregistre la fiche avant de passer à un outil.'],
   ['Préparer la garde','Ajoute une image du projet. Elle sera reprise sur la garde des rapports. Vérifie le cadrage et la lisibilité des coordonnées.'],
   ['Réviser le projet','Modifie l’indice de révision et décris les changements dans le champ dédié. Pour les modifications d’un seul élément, crée une nouvelle version de cet élément dans Géométrie.']],
  [['Données de contexte','Les coordonnées et les intervenants alimentent la garde. Les catégories d’usage et les réglages d’unités servent aux interfaces qui les reprennent. Vérifie les unités affichées à chaque saisie.'],
   ['Traçabilité','Un nouvel indice d’affaire conserve l’ancienne révision. Les versions d’éléments sont suivies séparément et peuvent être comparées depuis la géométrie.']]],
 profils:['Profilés et remplissages',
  [['Choisir ou créer une fiche','Sélectionne une famille du catalogue ou crée un profilé propre au projet. Vérifie la nuance, les dimensions, les axes, la masse et les propriétés de section avant de l’affecter.'],
   ['Renseigner un remplissage','Définis la composition du vitrage ou du panneau et sa masse surfacique. Vérifie l’ordre des couches, leur épaisseur et le sens extérieur–intérieur.'],
   ['Contrôler l’affectation','Reviens dans la géométrie pour choisir la fiche sur chaque montant, traverse ou baie. Une fiche de catalogue n’est utilisée que si elle a été affectée à l’élément.']],
  [['Propriétés de section','L’aire intervient dans la rigidité axiale, les inerties dans la flexion et la constante J dans la torsion. Vérifie les unités, les axes locaux et la rotation du profilé.'],
   ['Charges de masse','La masse linéique des profilés et la masse surfacique des remplissages servent au poids propre quand le modèle utilise ces données. Les masses complémentaires doivent être déclarées.']]],
 geometrie:['Géométrie des éléments',
  [['Créer le bon type','Choisis panneau de façade, poutre, angle 3D ou autre type proposé. Donne un repère unique et saisis les dimensions dans l’unité affichée.'],
   ['Construire le modèle','Affecte les profilés et remplissages. Vérifie les positions des montants et traverses, les sections, les rotations, les points d’attache et leurs blocages. Utilise les élévations et les coupes pour contrôler le résultat.'],
   ['Tracer une modification','Utilise Nouvelle version pour conserver le modèle précédent. Décris le changement, puis compare les versions en cas de doute. Vérifie ensuite les cas de charge et les attestations liés à la version active.']],
  [['Passage au modèle','Les dimensions fixent la géométrie. Les affectations donnent les propriétés et les masses. Les blocages d’appui déterminent les mouvements retenus dans le modèle de calcul.'],
   ['Contrôle visuel','Compare les cotes et axes affichés au plan. Une élévation correcte ne suffit pas à confirmer la stabilité ou les résistances de l’assemblage.']]],
 'calcul-facade':['Calcul statique de façade',
  [['Préparer l’élément','Sélectionne une façade enregistrée. Relis ses dimensions, sa trame, les profilés, les remplissages et les attaches. Vérifie en particulier les degrés de liberté et les axes.'],
   ['Définir les actions','Choisis les actions SIA, notamment le poids propre et la pression ou succion pertinente. Saisis ou vérifie les valeurs caractéristiques et leurs unités. Crée les cas ELU et ELS avec leurs coefficients signés.'],
   ['Lire les résultats','Contrôle la répartition des charges vers les barres, les réactions aux appuis et les efforts locaux. Examine les taux de profilés à l’ELU et les déplacements à l’ELS. Compare les sens et ordres de grandeur au plan.']],
  [['Modèle et équilibre','Le solveur travaille sur l’ossature de la façade. Les charges appliquées sont transférées aux barres selon la répartition affichée. Les appuis et jonctions imposent les blocages définis dans le modèle.'],
   ['Combinaisons','Les coefficients du cas multiplient les actions caractéristiques. Une pression et une succion correspondent à des sens opposés. Lis le repère et les signes avant de comparer deux cas.'],
   ['Contrôles','Les résultats du solveur alimentent les vérifications disponibles des profils et déplacements. Les ancrages et autres contrôles non représentés dans les résultats demandent une justification séparée.']]],
 'atelier-poutres':['Atelier poutres métalliques',
  [['Définir la barre','Saisis la longueur, sélectionne la section et le matériau, puis positionne les appuis. Vérifie la rotation du profilé et le sens des axes. Dans Données générales, le schéma 3D montre la géométrie et les appuis.'],
   ['Entrer les charges caractéristiques','Dans Action SIA 261, active le poids propre si nécessaire. Saisis les forces ponctuelles avec leur position, les charges réparties avec leurs deux limites et les couples de torsion autour de X. Vérifie les flèches et les cotes sur le modèle 3D.'],
   ['Créer et lire les cas','Compose les cas ELU et ELS dans la grille. Choisis le cas dans le panneau correspondant. Déplace le curseur de coupe le long de la poutre. À l’ELU, examine les efforts puis le contrôle de section. À l’ELS, lis les déplacements Y et Z.'],
   ['Contrôler la stabilité','Ouvre Stabilité pour activer le flambage et le déversement séparément. Renseigne le tronçon, les longueurs efficaces et les maintiens correspondant au détail constructif. Vérifie la portée du résultat avant de l’attester.']],
  [['Solveur','Le modèle utilise un calcul élastique au premier ordre sur une barre prismatique. Les charges sont projetées dans les axes globaux. La rotation de section transforme les rigidités et les efforts lus dans ses axes locaux.'],
   ['Pondération','Le schéma de saisie représente les actions caractéristiques. Dans les contrôles, le cas sélectionné applique ses coefficients à ces actions. Les réactions et efforts signés se lisent dans le repère indiqué.'],
   ['Résistance et limites','Le contrôle de section dépend de la classe justifiée et de la méthode retenue. Le flambage et le déversement emploient leurs hypothèses propres. Les taux de section seuls ne justifient pas la stabilité.']]],
 'atelier-ventile':['Façade ventilée',
  [['Préparer la façade','Sélectionne la fiche de l’élément, le revêtement, ses portées et le système de filières. Renseigne la trame, les consoles et les positions de reprise verticale.'],
   ['Reporter les actions','Sélectionne la pression ou la succion correspondant à la zone du projet. Vérifie sa valeur, son sens et le poids propre retenu selon le type de revêtement.'],
   ['Lire et documenter','Contrôle le chemin des charges du revêtement aux filières puis aux consoles. Lis les efforts ELU et les déplacements ELS. Ajoute le plan des fixations et les justificatifs dans Plans et annexes.']],
  [['Chemin de charge','La trame détermine les surfaces reprises et la répartition de charge vers le revêtement, les filières et les consoles. Le mode de reprise verticale modifie les réactions des consoles.'],
   ['Lecture des vérifications','Relis le cas de vent, les axes et les longueurs avant de comparer les efforts et flèches. Les contrôles dépendent des appuis et maintiens décrits par le modèle. Les fixations réelles doivent être rapprochées des hypothèses.']]],
 'calcul-angle':['Angles 3D',
  [['Contrôler la géométrie','Vérifie les largeurs A et B, la hauteur et l’angle en plan. Relis les profils, rotations et appuis sur les deux faces. Contrôle que le montant commun correspond à la configuration réelle.'],
   ['Saisir les cas','Crée les cas ELU ou ELS et renseigne les actions dans les axes globaux. Applique la pondération avant la saisie lorsque l’outil demande des efforts déjà pondérés. Reporte le poids propre dans les charges.'],
   ['Lire la réponse','Compare les réactions, les efforts locaux et les déplacements pour chaque cas. Vérifie le sens des charges et la cohérence des appuis dans la vue spatiale.']],
  [['Ossature spatiale','Les barres des deux faces travaillent dans un même repère. La géométrie, les orientations des sections et les blocages des nœuds conditionnent la répartition des efforts.'],
   ['Domaine','Les résultats dépendent de la topologie prise en charge. Vérifie les messages signalant les géométries ou appuis hors domaine avant d’utiliser la note.']]],
 'assemblages-visses':['Assemblages vissés',
  [['Définir la géométrie','Renseigne les dimensions en plan, le nombre de plaques, chaque nuance et épaisseur, la classe de vis, le diamètre de vis et le diamètre réel des trous. Saisis une trame ou les coordonnées de chaque vis.'],
   ['Préparer le calcul','Sélectionne les actions SIA et documente les cas ELU et ELS. Pour chaque cas analysé, saisis les efforts déterminants déjà calculés, leur point d’application et le moment éventuel. Vérifie les flèches et le signe de la traction normale.'],
   ['Lire le plan et les tableaux','Choisis le cas dans Répartition des efforts par vis. Dans le dessin, sélectionne la plaque puis une coupe. Le contour choisi apparaît en pointillés. Compare le taux déterminant et les contrôles à compléter.']],
  [['Efforts par vis','Les efforts directs sont répartis entre les vis. L’excentricité produit un moment autour du centre du groupe, qui ajoute à chaque vis une composante dépendant de sa position. La traction normale est répartie uniformément dans ce modèle.'],
   ['Plans de cisaillement','Deux plaques donnent un plan. Trois plaques donnent deux plans dans le montage symétrique prévu, avec partage égal vers les plaques extérieures. Le passage sur filet ou tige lisse change la section de cisaillement retenue.'],
   ['Plaques','Le perçage est déduit des longueurs nettes. Les contours droits disponibles sont comparés dans les cas couverts. Lis les indications de couverture pour les interactions, la pression locale et les géométries hors domaine.']]],
 'sous-constructions':['Sous-constructions',
  [['Créer une fiche','Donne un repère, décris la situation et joins le plan. Sélectionne les éléments associés afin de relier la sous-construction à son contexte.'],
   ['Documenter l’analyse','Choisis les actions et renseigne les cas. Associe à chaque cas les résultats importés, la grandeur représentée, les unités et les hypothèses du calcul.'],
   ['Documenter les ancrages','Dans Ancrage béton, ouvre Hilti PROFIS Engineering si nécessaire. Identifie le repère et les cas analysés, puis joins le détail, les codes articles et le rapport PDF. Vérifie le contenu avant d’attester la note.']],
  [['Vérification disponible','Les efforts et contraintes importés proviennent de l’analyse externe. Lorsqu’une résistance est renseignée, la fiche compare la contrainte saisie à la valeur de calcul et affiche un taux.'],
   ['Ancrages et preuves','Le rapport PDF importé constitue le justificatif attaché à la fiche. Vérifie que ses hypothèses, son support et ses cas concordent avec l’étude SOTTAS.']]],
 acroteres:['Acrotères',
  [['Décrire le montage','Renseigne le repère, la situation et le plan. Dans Tôle et fixation, indique la nuance, les épaisseurs, les entraxes, les vis, le support et la méthode de montage.'],
   ['Documenter les cas','Choisis les actions et crée les cas ELU et ELS. Joins les résultats externes à leur cas en indiquant les unités, hypothèses et remarques.'],
   ['Transmettre au dessin','Renseigne les consignes de fixation et les détails à reprendre. Joins les annexes, relis la conclusion et enregistre l’attestation avant impression.']],
  [['Chaîne de vérification','La fiche documente les actions, combinaisons et résultats fournis. Le contrôle de contrainte, lorsqu’il est renseigné, est une comparaison à la résistance affichée.'],
   ['Domaine','Lis la portée de chaque contrôle. Les fixations, appuis et autres éléments non modélisés dans les résultats importés doivent être justifiés dans les annexes.']]]
};
guides['atelier-poutres'][1].push(['Exemple de saisie','Pour une poutre de 4 m et une force à mi-portée, indique x = 2 m dans la charge ponctuelle. Vérifie dans la vue 3D que la flèche est au milieu et dans le bon sens. Contrôle ensuite que la somme des réactions équilibre les charges du cas choisi.']);
guides['assemblages-visses'][1].push(['Exemple de saisie','Pour quatre vis en rectangle, donne deux rangées et deux colonnes, les deux entraxes et les cotes de la première vis. Renseigne les trous d’après le plan. Si l’effort traverse le centre du groupe, sa contribution au moment par excentricité est nulle.']);
guides['calcul-facade'][1].push(['Avant d’imprimer','Vérifie que les pièces et les cas du rapport correspondent au plan de la dernière version. Joins les plans et justificatifs. Dans Contrôle de plausibilité, atteste le calcul seulement après tes propres vérifications.']);
const titles={fr:['Mode d’emploi','Manuel d’utilisation','Manuel de calcul','Sommaire','Fermer','Imprimer / PDF'],
 de:['Anleitung','Benutzerhandbuch','Berechnungshandbuch','Inhalt','Schliessen','Drucken / PDF'],
 es:['Guía de uso','Manual de usuario','Manual de cálculo','Contenido','Cerrar','Imprimir / PDF'],
 en:['User guide','User manual','Calculation manual','Contents','Close','Print / PDF']};

function sectionList(sections){
 const article=document.createElement('article');
 const list=document.createElement('ol');
 for(const [i,[heading,text]] of sections.entries()){
  const link=document.createElement('a');link.href='#context-help-'+i;link.textContent=heading;
  link.onclick=event=>{event.preventDefault();article.querySelector('[id="context-help-'+i+'"]').scrollIntoView({block:'start'});};
  const li=document.createElement('li');li.append(link);list.append(li);
  const section=document.createElement('section');section.id='context-help-'+i;
  const h=document.createElement('h3');h.textContent=(i+1)+'. '+heading;
  const p=document.createElement('p');p.textContent=text;section.append(h,p);article.append(section);
 }
 article.prepend(list);
 return article;
}
export function openContextManual(tool,language='fr',nativeActions){
 const t=titles[language]??titles.fr,guide=(tool==='actions'?['Actions SIA 261',[],[]]:guides[tool])??guides.accueil;
 const dialog=document.createElement('dialog');
 dialog.className='context-manual';
 dialog.innerHTML='<header><div><small></small><h2 id="context-manual-title"></h2></div><button type="button" data-close></button></header>'+
  '<nav aria-label="'+t[0]+'"><button type="button" data-kind="0"></button><button type="button" data-kind="1"></button><button type="button" data-print></button></nav><div data-manual-content></div>';
 dialog.setAttribute('aria-labelledby','context-manual-title');
 dialog.querySelector('small').textContent=t[0];dialog.querySelector('h2').textContent=guide[0];
 dialog.querySelector('[data-close]').textContent=t[4];dialog.querySelector('[data-print]').textContent=t[5];
 const buttons=[...dialog.querySelectorAll('[data-kind]')],body=dialog.querySelector('[data-manual-content]');
 let current=0;
 const show=kind=>{
  current=kind;
  buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===kind)));
  body.replaceChildren(sectionList(guide[kind+1]));
  if(language!=='fr'&&tool!=='actions'){
   const message=document.createElement('p');message.className='context-manual-language';
   message.textContent={de:'Ausführliches Handbuch auf Französisch.',es:'Manual detallado en francés.',en:'Detailed manual available in French.'}[language]??'';
   body.prepend(message);
  }
  body.scrollTop=0;
 };
 buttons.forEach((button,i)=>{
  button.textContent=t[i+1];button.onclick=async()=>{
   if(tool==='actions'&&nativeActions){
    dialog.close();
    await nativeActions(i);
   }else show(i);
  };
 });
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();
 dialog.querySelector('[data-print]').onclick=()=>{
  if(tool==='actions'&&nativeActions){dialog.close();nativeActions(current);return;}
  const popup=window.open('','_blank');
  if(!popup)return;
  popup.document.title=t[current+1]+' · '+guide[0];
  const style=popup.document.createElement('style');style.textContent='body{font:11pt/1.55 Arial;max-width:180mm;margin:12mm auto;padding:0 8mm}h1{color:#763242}h3{break-after:avoid}section{break-inside:avoid}';
  const heading=popup.document.createElement('h1');heading.textContent=popup.document.title;
  popup.document.head.append(style);
  popup.document.body.append(heading,popup.document.importNode(sectionList(guide[current+1]),true));popup.print();
 };
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);
 if(tool==='actions'&&nativeActions){
  body.textContent=t[1]+' · '+t[2];
  dialog.querySelector('[data-print]').hidden=true;
 }else show(0);
 dialog.showModal();
}

