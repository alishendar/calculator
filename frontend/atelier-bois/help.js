"use strict";

const fieldHelp = {
  "panelHumidity": ["Classe d’humidité du panneau selon les TCB 1. Pour les panneaux SWP, assurez-vous que le produit est déclaré pour l’environnement choisi."],
  "panelDuration": ["Classe de durée utilisée pour le facteur ηmod des TCB 1, page 29. Le calcul prend permanente si Q est nul."],
  "panelDirection": ["Sens de la portée par rapport aux fibres ou lamelles des couches extérieures du panneau."],
  "panelDensity": ["Masse volumique réelle ou déclarée pour le calcul du poids propre. Reprenez la donnée fabricant plutôt que la densité caractéristique de résistance."],
  "stabFamily": ["Famille de résineux utilisée pour les formules simplifiées d’élancement de la SIA 265."],
  "stabN": ["Valeur positive de l’effort de compression de calcul parallèle au fil."],
  "stabLy": ["Longueur de flambage efficace autour de l’axe y, associée à la flexion sur la dimension h."],
  "stabLz": ["Longueur de flambage efficace autour de l’axe z, associée à la flexion sur la dimension b."],
  "stabFc": ["Résistance de calcul en compression parallèle au fil, applicable à la situation de projet."],
  "stabM": ["Valeur absolue du moment de calcul sur la hauteur h."],
  "stabBrace": ["Distance entre deux maintiens latéraux de type appui à fourche, dans le modèle de flexion constante."],
  "stabFm": ["Résistance de calcul en flexion avant réduction au déversement."],
  "cutDepth": ["Hauteur de bois enlevée. La hauteur résiduelle vaut h moins cette profondeur et doit atteindre au minimum la moitié de h pour le tableau 16."],
  "cutOffset": ["Distance entre la ligne de la réaction d’appui et l’angle de la réduction. Le tableau 16 s’applique jusqu’à c = 0,4 h."],
  "cutMaterial": ["Pour le bois massif résineux, Δh₀ = 25 mm. Pour le lamellé-collé résineux, Δh₀ = 45 mm."],
  "cutStress": ["Identifiez si l’effort à la réduction provoque une traction ou une compression perpendiculaire au fil. La traction entraîne une réduction de la résistance selon le tableau 16."],
  "cutFv": ["Résistance de calcul au cisaillement selon le référentiel et les conditions de projet. L’outil lui applique kᵣₑd."],
  "cutForce": ["Valeur absolue de l’effort tranchant ELU à la section réduite, en kN."],
  "plateMode": ["Mode automatique pour les sections et le bloc. Le matage automatique s’applique aux boulons. Le mode manuel utilise les résistances saisies."],
  "plateGrade": ["Les nuances S235, S275 et S355 reprennent les bandes d’épaisseur de l’atelier SOTTAS jusqu’à 80 mm. Choisissez Personnalisée pour d’autres valeurs d’acier."],
  "plateFy": ["Limite d’élasticité nominale à l’épaisseur de la plaque."],
  "plateFu": ["Résistance ultime nominale à l’épaisseur de la plaque."],
  "plateDiameter": ["Diamètre nominal du boulon pour le matage. Pour une fixation propriétaire, documentez son diamètre selon la fiche."],
  "plateHole": ["Diamètre du trou circulaire, utilisé pour les distances et les sections nettes."],
  "plateFub": ["Résistance ultime du matériau du boulon pour le calcul de matage."],
  "plateGamma0": ["Coefficient partiel de la résistance de section brute et du terme de cisaillement du bloc."],
  "plateGamma2": ["Coefficient partiel de rupture appliqué à la section nette et au matage."],
  "platePath": ["Confirmez la traction centrée dans le plan de la plaque pour vérifier sections brute et nette et déchirement en bloc."],
  "plateMoment": ["Moment de calcul positif à reprendre par un couple traction–compression. Pour inverser le sens, changez le côté de la rangée tendue."],
  "plateLever": ["Distance entre l’axe de la rangée tendue et la résultante de compression, en millimètres. Cette distance doit être justifiée par le détail constructif."],
  "plateRow": ["Sélectionnez la rangée extérieure qui reprend la traction du moment. L’outil répartit le supplément à parts égales entre ses fixations."],
  "plateContactArea": ["Aire efficace de contact comprimée utilisée pour comparer la résistance de contact à MEd/z. Zéro laisse le contrôle à compléter."],
  "plateContactStress": ["Résistance de calcul en compression applicable au contact. Elle doit refléter la pièce comprimée, l’angle au fil et les conditions d’appui."],
  "beamLoadlabel": ["Repère facultatif, repris dans la liste des charges de la note."],
  "beamLoadkind": ["G désigne une action permanente. Q désigne une action variable. Les charges Q font partie de la même action dans ce modèle."],
  "beamLoadvalue": ["Valeur caractéristique descendante. Saisissez des kN pour une force ponctuelle ou des kN/m pour une charge répartie."],
  "beamLoadstart": ["Distance depuis l’appui A. Pour une charge ponctuelle, placez-la entre les deux appuis. Une charge répartie peut commencer à l’appui A."],
  "beamLoadend": ["Fin de la zone chargée mesurée depuis A. Elle doit se situer après le début et au plus à l’appui B."],
  "jointWood": ["Choix visuel du bois d’ancrage. En lamellé-collé, les lignes de colle et les fibres sont représentées sur les faces visibles."],
  "jointLayers": ["Nombre de lamelles tracées sur le bois d’ancrage. Ce réglage ne modifie pas les résistances de calcul."],
  "connection": ["Choisissez un joint sans métal par compression de contact, un embrèvement simple, ou un groupe de fixations bois–bois ou bois–acier."],
  "contactForce": ["Effort de compression de calcul transmis par les surfaces en contact, en kN."],
  "contactAngle": ["Pour le joint comprimé, angle entre la force et le fil de la pièce A. Pour l’embrèvement, β est l’angle avec le fil de l’entrait, dans le domaine couvert jusqu’à 60°."],
  "contactAngleB": ["Angle entre le même effort de compression et le fil de la deuxième pièce."],
  "contactArea": ["Surface réelle de contact comprimée en mm². La force est supposée normale à la surface et la pression uniforme."],
  "contactFc0": ["Résistance de calcul en compression parallèle au fil. Utilisez une valeur applicable aux pièces du joint et aux conditions du projet."],
  "contactFc90": ["Résistance de calcul en compression perpendiculaire au fil. Pour deux matériaux différents, une valeur commune conservatrice peut être utilisée."],
  "woodFamily": ["Le type de bois fixe le facteur d’avant-bois de l’embrèvement selon la SIA 265 § 6.9.2. Bois massif : 0,6. Lamellé-collé : 0,8."],
  "contactFv": ["Résistance de calcul au cisaillement de l’avant-bois, en MPa. Le facteur réducteur d’embrèvement est appliqué automatiquement."],
  "frontLength": ["Longueur d’avant-bois mesurée dans le sens du fil de l’entrait. Le contrôle compare la longueur saisie à la longueur minimale calculée."],
  "notchWidth": ["Largeur efficace de l’arbalétrier participant au contact, en mm."],
  "notchDepth": ["Profondeur de l’entaille simple. Le contrôle vérifie la profondeur minimale par compression et la profondeur maximale selon h et β."],
  "tieHeight": ["Hauteur de l’entrait avant découpe. Elle sert à fixer la profondeur d’entaille maximale."],
  "rafterHeight": ["Hauteur de l’arbalétrier dans la coupe de l’assemblage. Elle est comparée à la hauteur minimale calculée."],
  "forceMode": ["Entrez les deux composantes séparément, ou saisissez la résultante et son angle par rapport à l’axe de la fixation."],
  "forceTotal": ["Valeur de calcul de la résultante centrée appliquée au groupe de fixations."],
  "forceAngle": ["Angle entre la résultante et l’axe orienté vers l’arrachement. 0° donne une traction pure et 90° un cisaillement pur."],
  "screwGrain": ["Angle aigu entre l’axe de la fixation et le fil dans le bois d’ancrage. Servez-vous de cet angle pour choisir la résistance axiale dans votre table ou fiche."],
  "shearGrain": ["Angle aigu entre la composante perpendiculaire à l’axe de la fixation et le fil. Il sert à choisir les résistances et les distances applicables."],
  "plateThickness": ["Épaisseur de la plaque acier. Elle documente la configuration et doit correspondre aux résistances de plaque saisies."],
  "plateV": ["Résistance latérale de calcul disponible pour la plaque entière, au plus faible des modes vérifiés. Saisissez 0 si elle reste à vérifier."],
  "plateN": ["Résistance de calcul de la plaque sous l’effort axial du groupe. Considérez notamment le poinçonnement et la flexion locale. Saisissez 0 si elle reste à vérifier."],
  "note": [
    "Identifiant libre repris dans la note imprimée. Exemple : P-01, plancher du niveau 2."
  ],
  "ref": [
    "Indiquez le document, l’édition et la page d’où viennent les données. Pour un produit, précisez la fiche technique ou l’évaluation technique européenne (ETE) et sa version."
  ],
  "L": [
    "Distance entre les lignes de réaction des deux appuis, mesurée dans le sens de portée. Saisissez-la en mètres."
  ],
  "b": [
    "Largeur de la section rectangulaire, en millimètres. Elle entre dans l’aire, l’inertie et la surface d’appui."
  ],
  "h": [
    "Dimension de la section dans le sens de flexion, en millimètres. Pour un plateau, il s’agit de l’épaisseur totale."
  ],
  "bearingA": [
    "Longueur de contact entre la poutre et le support A, mesurée dans le sens de portée. L’aire de contact est b × cette longueur."
  ],
  "bearingB": [
    "Longueur de contact entre la poutre et le support B, mesurée dans le sens de portée. L’aire de contact est b × cette longueur."
  ],
  "material": [
    "Choisissez la classe indiquée sur la déclaration du produit. Le catalogue contient des classes de bois massif et de lamellé-collé. Pour des données fabricant, un CLT ou un autre panneau multicouche, choisissez Personnalisé dans le module concerné."
  ],
  "factorMode": [
    "En mode automatique, le logiciel calcule kmod, γM et kdef à partir des réglages affichés. Choisissez la saisie manuelle pour appliquer les valeurs du référentiel de votre projet."
  ],
  "serviceClass": [
    "La classe de service décrit les conditions d’humidité du bois en exploitation. Elle intervient dans kmod et kdef.",
    [
      "Classe",
      "Situation indicative"
    ],
    [
      [
        "1",
        "Intérieur chauffé et sec"
      ],
      [
        "2",
        "Milieu plus humide, généralement sous abri"
      ],
      [
        "3",
        "Milieu plus humide que la classe 2, par exemple exposition directe aux intempéries"
      ]
    ],
    "§ 2.2"
  ],
  "loadDuration": [
    "Choisissez la classe de durée de l’action déterminante de la combinaison. Quand seules des actions permanentes sont saisies, l’outil prend la classe permanente.",
    [
      "Classe",
      "Durée cumulée indicative"
    ],
    [
      [
        "Permanente",
        "> 10 ans"
      ],
      [
        "Longue",
        "6 mois à 10 ans"
      ],
      [
        "Moyenne",
        "1 semaine à 6 mois"
      ],
      [
        "Courte",
        "< 1 semaine"
      ],
      [
        "Instantanée",
        "Action appliquée sur un temps très bref"
      ]
    ],
    "§ 2.1"
  ],
  "kmod": [
    "Ajuste la résistance caractéristique du bois selon l’humidité et la durée de charge. Le logiciel utilise fₙ,d = fₙ,k × kmod / γM. Le tableau s’applique au bois massif et au lamellé-collé.",
    [
      "Service",
      "Permanente",
      "Longue",
      "Moyenne",
      "Courte",
      "Instantanée"
    ],
    [
      [
        1,
        "0,60",
        "0,70",
        "0,80",
        "0,90",
        "1,10"
      ],
      [
        2,
        "0,60",
        "0,70",
        "0,80",
        "0,90",
        "1,10"
      ],
      [
        3,
        "0,50",
        "0,55",
        "0,65",
        "0,70",
        "0,90"
      ]
    ],
    "tableau 3.2"
  ],
  "gammaM": [
    "Coefficient partiel de matériau. Il divise la résistance caractéristique après application de kmod. Les valeurs ci-dessous sont celles utilisées par le mode automatique.",
    [
      "Matériau",
      "γM"
    ],
    [
      [
        "Bois massif",
        "1,30"
      ],
      [
        "Lamellé-collé",
        "1,25"
      ]
    ],
    "tableau 3.1"
  ],
  "creep": [
    "Le coefficient kdef augmente la flèche à long terme. Il s’applique à l’action permanente et à la part quasi permanente de l’action variable.",
    [
      "Classe de service",
      "kdef · bois massif et lamellé-collé"
    ],
    [
      [
        "1",
        "0,60"
      ],
      [
        "2",
        "0,80"
      ],
      [
        "3",
        "2,00"
      ]
    ],
    "tableau 9.1"
  ],
  "E": [
    "Module d’élasticité moyen dans le sens porteur. Saisissez la valeur en MPa. Plus E est grand, plus la flèche calculée est faible."
  ],
  "fm": [
    "Résistance de calcul en flexion en MPa. En saisie personnalisée, entrez la valeur de calcul pour le cas étudié, avec ses coefficients déjà appliqués."
  ],
  "fv": [
    "Résistance de calcul au cisaillement en MPa, avec les corrections de matériau applicables. La réduction géométrique éventuelle est traitée par le facteur d’aire."
  ],
  "fc": [
    "Résistance de calcul en compression perpendiculaire au fil en MPa. L’outil compare cette valeur à la pression moyenne sur la surface réelle de contact."
  ],
  "shearFactor": [
    "Multiplie l’aire de la section pour obtenir l’aire utilisée au contrôle de cisaillement. La valeur 1 conserve l’aire entière. Une valeur entre 0 et 1 réduit cette aire selon la méthode applicable au projet."
  ],
  "density": [
    "Poids par unité de volume, en kN/m³. Avec une masse volumique ρ en kg/m³, le poids volumique vaut environ ρ × 0,00981."
  ],
  "weight": [
    "« Ajouter automatiquement » ajoute le poids propre calculé à la charge permanente. Choisissez « Déjà compris / exclu » si vous l’avez inclus dans la charge permanente ou si vous souhaitez l’écarter du cas étudié."
  ],
  "g": [
    "Charge permanente caractéristique répartie. Par exemple, revêtement ou élément fixe. Si le poids propre est ajouté automatiquement, laissez-le de côté dans cette saisie."
  ],
  "q": [
    "Charge variable caractéristique répartie. Par exemple, une charge d’exploitation. Saisissez 0 si elle est absente."
  ],
  "P": [
    "Force variable caractéristique ponctuelle en kN. La position se règle séparément. Saisissez 0 pour un cas sans force ponctuelle."
  ],
  "a": [
    "Distance entre l’appui A et le point d’application de la force. Si la force est active, le point doit se trouver à l’intérieur de la portée."
  ],
  "gammaG": [
    "Multiplie les actions permanentes G dans la combinaison ELU simplifiée de l’outil. La valeur initiale 1,35 est un exemple. La valeur à saisir dépend de la combinaison et du référentiel de projet."
  ],
  "gammaQ": [
    "Multiplie l’action variable Q dans la combinaison ELU simplifiée de l’outil. La valeur initiale 1,50 est un exemple. Utilisez le coefficient applicable à votre combinaison."
  ],
  "psi": [
    "Part de l’action variable retenue pour l’effet de longue durée dans la flèche finale. Saisissez une valeur de 0 à 1 selon la catégorie de charge et le référentiel de projet.",
    [
      "Catégorie d’exploitation",
      "Exemple de ψ₂"
    ],
    [
      [
        "A · Habitation",
        "0,30"
      ],
      [
        "B · Bureaux",
        "0,30"
      ],
      [
        "C · Lieux de rassemblement",
        "0,60"
      ],
      [
        "D · Commerces",
        "0,60"
      ]
    ],
    "tableau 2.2, extraits"
  ],
  "limitI": [
    "Dénominateur du critère de flèche instantanée L/n. Exemple : avec 300 et une portée de 3 m, la limite vaut 10 mm. Choisissez selon l’usage et les exigences du projet."
  ],
  "limitF": [
    "Dénominateur du critère de flèche finale L/n, fluage compris. Exemple : avec 250 et une portée de 5 m, la limite vaut 20 mm."
  ],
  "fastener": [
    "Indiquez le type de fixation du groupe. Le choix identifie la fixation. Les résistances et les minima proviennent de la fiche ou de la table applicable."
  ],
  "V": [
    "Effort latéral total de calcul du groupe, en kN. Saisissez sa valeur à l’ELU. L’outil suppose une répartition uniforme."
  ],
  "N": [
    "Traction totale de calcul suivant l’axe des fixations, en kN. Saisissez 0 si le groupe ne reprend aucune traction axiale."
  ],
  "Rv": [
    "Résistance latérale de calcul d’une fixation avant application du facteur de groupe. Utilisez les données correspondant au produit, aux épaisseurs et au nombre de plans de cisaillement."
  ],
  "Rn": [
    "Résistance axiale de calcul d’une fixation avant application du facteur de groupe. Utilisez la valeur applicable au produit et à l’ancrage. Une valeur nulle correspond à une absence de capacité saisie."
  ],
  "eff": [
    "Facteur appliqué aux résistances unitaires pour tenir compte de l’efficacité du groupe. La valeur 1 conserve la pleine résistance. Utilisez le facteur prévu par la référence pour cet assemblage."
  ],
  "rule": [
    "Si cisaillement et traction sont présents ensemble, utilisez la règle d’interaction indiquée par la référence.",
    [
      "Règle",
      "Vérification"
    ],
    [
      [
        "Linéaire",
        "ηV + ηN ≤ 1"
      ],
      [
        "Quadratique",
        "ηV² + ηN² ≤ 1"
      ],
      [
        "À renseigner",
        "Le contrôle combiné reste à définir"
      ]
    ]
  ],
  "cols": [
    "Nombre de fixations successives parallèlement au fil, dans chaque rangée. Valeur entière de 1 à 50."
  ],
  "rows": [
    "Nombre de rangées réparties dans la largeur, perpendiculairement au fil. Valeur entière de 1 à 50."
  ],
  "length": [
    "Longueur totale de la pièce contrôlée dans le sens du fil. Elle sert à calculer la distance restante du groupe au bout droit."
  ],
  "width": [
    "Pour l’assemblage, largeur de la pièce entre ses deux rives. Pour la conversion de charge, largeur de surface dont la charge est reprise par une poutre."
  ],
  "a1": [
    "Distance d’axe en axe entre deux fixations successives dans le sens du fil."
  ],
  "a2": [
    "Distance d’axe en axe entre deux rangées de fixations perpendiculairement au fil."
  ],
  "end": [
    "Distance entre le bout gauche de la pièce et le premier axe de fixation, dans le sens du fil."
  ],
  "minA1": [
    "Entraxe minimal parallèle au fil indiqué par votre référence. Il peut dépendre du diamètre, du type de fixation, du préperçage et de la direction de l’effort."
  ],
  "minA2": [
    "Entraxe minimal perpendiculaire au fil indiqué par votre référence. Appliquez les conditions d’utilisation de la fixation."
  ],
  "minEnd": [
    "Distance minimale entre l’axe d’une fixation et un bout de pièce. Le champ s’applique aux deux bouts. Si les valeurs diffèrent, entrez le maximum pour un contrôle conservateur."
  ],
  "minSide": [
    "Distance minimale entre l’axe d’une fixation et une rive latérale. Le champ s’applique aux deux rives. Si les valeurs diffèrent, entrez le maximum pour un contrôle conservateur."
  ],
  "EI": [
    "Rigidité de flexion effective du produit par mètre de largeur et dans le sens porteur. Pour un multicouche, utilisez la valeur fabricant adaptée à la composition et aux conditions du calcul."
  ],
  "MR": [
    "Moment résistant de calcul du plateau par mètre de largeur dans le sens porteur. Reportez la valeur de calcul applicable au produit et à la configuration."
  ],
  "VR": [
    "Effort tranchant résistant de calcul par mètre de largeur. Pour un multicouche, vérifiez que la valeur couvre les modes de cisaillement pertinents du produit."
  ],
  "mass": [
    "Masse du panneau par mètre carré. Le logiciel calcule le poids propre en multipliant par 0,00981 pour obtenir des kN/m²."
  ],
  "surface": [
    "Charge rapportée à un mètre carré. Le logiciel la multiplie par la largeur tributaire pour obtenir la charge linéique en kN/m."
  ]
};

function helpButton(key, title) {
  return '<button type="button" class="help-button" data-help="'+key+'" data-title="'+esc(title)+'" aria-haspopup="dialog" aria-label="Aide pour '+esc(title)+'">?</button>';
}

function enableFieldHelp() {
  const dialog=$("fieldHelpDialog");
  const toggle=$("toggleHelp");
  const preference="sottas-field-help";
  let enabled=true;
  try {enabled=(localStorage.getItem(preference)??(window===parent?localStorage.getItem("sottas-wood-field-help"):null))!=="off";} catch {}
  function displayPreference(){
    document.documentElement.classList.toggle("hide-field-help",!enabled);
    toggle.setAttribute("aria-pressed",String(enabled));
    toggle.textContent=enabled?"Aides : activées":"Aides : désactivées";
  }
  displayPreference();
  toggle.addEventListener("click",()=>{
    enabled=!enabled;
    try {localStorage.setItem(preference,enabled?"on":"off");} catch {}
    displayPreference();
    window.dispatchEvent(new Event("sottas-help-change"));
  });
  addEventListener("storage",event=>{
    if(event.key!==preference)return;
    enabled=event.newValue!=="off";
    displayPreference();
    if(!enabled&&dialog.open)dialog.close();
  });
  document.addEventListener("click", event => {
    const button=event.target.closest("button[data-help]");
    if (!button) return;
    const [description,headers,rows,reference]=fieldHelp[button.dataset.help];
    $("fieldHelpTitle").textContent=button.dataset.title;
    $("fieldHelpBody").innerHTML='<p>'+esc(description)+'</p>'+
      (headers?'<div class="help-table">'+table(headers.map(esc),rows.map(row=>row.map(esc)))+'</div>':'')+
      (reference?'<p class="muted">Source · <a href="'+TimberCatalog.source+'" target="_blank" rel="noopener">Swedish Wood, Design of timber structures, vol. 2 · '+esc(reference)+'</a></p>':'');
    const control=button.closest('.field')?.querySelector('input,select,textarea');
    document.dispatchEvent(new CustomEvent('sottas-wood-help-open',{detail:{control,body:$("fieldHelpBody"),title:button.dataset.title}}));
    dialog.showModal();
  });
}
