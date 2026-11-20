export const guides={
  "fr": {
    "title": "Guide illustré — où saisir les valeurs ?",
    "intro": "Les planches ci-dessous reproduisent les groupes de saisie et montrent leur effet. Les valeurs illustrées sont des exemples ; les réglages du projet peuvent les afficher en m, cm ou mm et en N ou kN.",
    "geometry": "01 · Trame & orientations",
    "fields": [
      "Trame latérale Z",
      "Nombre de trames latérales",
      "Trame verticale Y",
      "Nombre de trames verticales",
      "Entraxe F2",
      "Longueur du profil / première pièce"
    ],
    "values": [
      "2 000 mm",
      "3",
      "3 000 mm",
      "4",
      "600 mm",
      "6 000 mm / 0"
    ],
    "geomNotes": [
      "Largeur Z = 2 000 × 3 = 6 000 mm",
      "Hauteur Y = 3 000 × 4 = 12 000 mm",
      "Orange : F1 sur consoles ; bleu : F2 côté revêtement.",
      "Le dessin garde une échelle commune pour X, Y et Z."
    ],
    "location": "Où : colonne de gauche, groupe",
    "loads": "02 · Actions sur le revêtement",
    "loadFields": [
      "Poids propre : 25 kg/m²",
      "Vent : 0,8 kN/m² · succion",
      "ELU : γG = 1,35 · γQ = 1,50",
      "ELS : γG = 1,00 · γQ = 1,00",
      "Reprise verticale : haut / toutes"
    ],
    "flow": [
      "Revêtement",
      "F2",
      "F1",
      "Consoles",
      "Béton"
    ],
    "loadNotes": [
      "ELU → forces, moments et taux η",
      "ELS → déplacement uX",
      "La reprise verticale change quelles connexions portent le poids."
    ],
    "detail": "03–04 · Profils, console & montage",
    "detailFields": [
      "Longueur console = 160 mm",
      "Dépassement a = 25 mm",
      "B F1 = 70 mm · profondeur F2 = 30 mm",
      "Hauteur console = 160 mm",
      "2 vis · entraxe vertical 100 mm"
    ],
    "detailNotes": [
      "Déport total e = 160 + 25 + 30 = 215 mm",
      "Insertion F1 = B − a = 70 − 25 = 45 mm",
      "Augmenter a augmente e et réduit l’insertion.",
      "Le bras des vis dépend de la hauteur et de l’entraxe."
    ],
    "settings": "En-tête · Réglages du projet",
    "settingsFields": [
      "Longueurs : mm / cm / m",
      "Forces : kN / N",
      "Entreprise et logo : image PNG, JPEG ou WebP",
      "Couleur générale : choisir la couleur de l’entreprise"
    ],
    "settingsNotes": [
      "Même valeur physique : 1 200 mm = 120 cm = 1,2 m",
      "Même force : 0,8 kN = 800 N",
      "Le logo et la couleur sont repris dans le rapport.",
      "Enregistrer le projet pour conserver ces réglages."
    ],
    "matrix": "Quel paramètre influence quoi ?",
    "heads": [
      "Où saisir",
      "Valeur / paramètre",
      "Effet à observer"
    ],
    "rows": [
      [
        "01 · Consoles",
        "Entraxes et nombre de trames",
        "Dimensions totales, nombre d’appuis, portées, efforts et flèches."
      ],
      [
        "01 · F1 / F2",
        "Orientation et configuration",
        "Chemin de charge ; poids repris en effort normal sur les verticales, en flexion sur les horizontales."
      ],
      [
        "01 · F2",
        "Entraxe ou nombre de trames",
        "Largeurs tributaires et charge de chaque ligne ; dernier intervalle éventuellement raccourci."
      ],
      [
        "01 · F1 / F2",
        "Longueur, première pièce, raccord libre/rigide",
        "Position des coupures, porte-à-faux, continuité, réactions et moments. Un raccord rigide exige un détail réel."
      ],
      [
        "02 · Actions",
        "Poids, vent et sens du vent",
        "Intensité et signe des actions ; pression/succion inverse Nx."
      ],
      [
        "02 · Facteurs ELU",
        "γG / γQ",
        "Actions ELU et taux de contrainte. Ne change pas les déplacements ELS."
      ],
      [
        "02 · Facteurs ELS",
        "γG / γQ",
        "Déformations ELS. Ne change pas les taux ELU."
      ],
      [
        "02 · Reprise verticale",
        "Haut uniquement / toutes",
        "Répartition du poids et effort normal ; position des consoles porteuses."
      ],
      [
        "03 · Profils",
        "Forme, H/B/C, épaisseurs",
        "Aire, inerties, contraintes, rigidité et aptitude au pliage."
      ],
      [
        "03 · Matériau",
        "E, fy/f0,2, γM et état",
        "E agit sur les déplacements ; fy/γM sur la résistance de calcul. Vérifier les données matière."
      ],
      [
        "03 · L maintenu",
        "Maintenu / tenseur complet",
        "Hypothèse de courbure et contraintes du L ; maintien réel à justifier."
      ],
      [
        "03–04 · Montage",
        "Longueur console et dépassement",
        "Bras e, moment au béton, traction estimée des ancrages et insertion de F1."
      ],
      [
        "04 · Ancrages",
        "Hauteur, nombre et entraxe des vis",
        "Bras de levier et estimation traction/cisaillement par vis. Ne réduit pas le moment extérieur e·Vy."
      ],
      [
        "En-tête · Réglages",
        "Unités, langue, logo, couleur",
        "Présentation et contenu du rapport ; aucun changement des résultats physiques."
      ]
    ],
    "walk": "Exercice guidé",
    "steps": [
      "Saisir la géométrie de la première planche et choisir des longueurs/raccords qui assurent au moins deux appuis par pièce. Vérifier 6 000 × 12 000 mm dans l’élévation.",
      "Modifier uniquement le vent de 0,8 à 1,6 kN/m² : les contributions du vent doublent dans le modèle linéaire. Le poids reste identique.",
      "Remettre 0,8 puis augmenter uniquement γQ ELU : les efforts ELU augmentent ; le déplacement ELS ne change pas.",
      "Changer mm → m dans les réglages : 2 000 devient 2. Le schéma et les actions physiques restent identiques.",
      "Augmenter le dépassement de 25 à 35 mm : e augmente de 10 mm et l’insertion diminue de 10 mm. Vérifier le moment au béton et la traction estimée."
    ]
  },
  "en": {
    "title": "Illustrated guide — where do values go?",
    "intro": "These plates reproduce input groups and show their effect. Illustrated values are examples; project settings can display lengths in m, cm or mm and forces in N or kN.",
    "geometry": "01 · Grid and orientations",
    "fields": [
      "Lateral spacing Z",
      "Number of lateral bays",
      "Vertical spacing Y",
      "Number of vertical bays",
      "Rail2 spacing",
      "Fabrication / first-piece length"
    ],
    "values": [
      "2,000 mm",
      "3",
      "3,000 mm",
      "4",
      "600 mm",
      "6,000 mm / 0"
    ],
    "geomNotes": [
      "Width Z = 2,000 × 3 = 6,000 mm",
      "Height Y = 3,000 × 4 = 12,000 mm",
      "Orange: rail1 on brackets; blue: rail2 towards cladding.",
      "The drawing uses one common X/Y/Z scale."
    ],
    "location": "Where: left-hand input column, group",
    "loads": "02 · Cladding actions",
    "loadFields": [
      "Dead load: 25 kg/m²",
      "Wind: 0.8 kN/m² · suction",
      "ULS: γG = 1.35 · γQ = 1.50",
      "SLS: γG = 1.00 · γQ = 1.00",
      "Vertical transfer: top / all"
    ],
    "flow": [
      "Cladding",
      "Rail2",
      "Rail1",
      "Brackets",
      "Concrete"
    ],
    "loadNotes": [
      "ULS → actions, moments and utilisation η",
      "SLS → displacement uX",
      "Vertical transfer changes which connections carry gravity."
    ],
    "detail": "03–04 · Sections, bracket and assembly",
    "detailFields": [
      "Bracket length = 160 mm",
      "Assembly offset a = 25 mm",
      "Rail1 B = 70 mm · rail2 depth = 30 mm",
      "Bracket height = 160 mm",
      "2 anchors · vertical pitch 100 mm"
    ],
    "detailNotes": [
      "Total eccentricity e = 160 + 25 + 30 = 215 mm",
      "Rail1 insertion = B − a = 70 − 25 = 45 mm",
      "Increasing a increases e and reduces insertion.",
      "Anchor lever arm depends on height and pitch."
    ],
    "settings": "Header · Project settings",
    "settingsFields": [
      "Lengths: mm / cm / m",
      "Forces: kN / N",
      "Company and logo: PNG, JPEG or WebP image",
      "General colour: choose your company colour"
    ],
    "settingsNotes": [
      "Same length: 1,200 mm = 120 cm = 1.2 m",
      "Same force: 0.8 kN = 800 N",
      "Logo and colour are included in the report.",
      "Save the project to retain these settings."
    ],
    "matrix": "Which input affects which result?",
    "heads": [
      "Input location",
      "Value / parameter",
      "Effect to inspect"
    ],
    "rows": [
      [
        "01 · Brackets",
        "Spacings and bay counts",
        "Overall dimensions, support count, spans, actions and deflections."
      ],
      [
        "01 · Rail1 / Rail2",
        "Orientation and configuration",
        "Load path; vertical rails carry gravity axially, horizontal rails in bending."
      ],
      [
        "01 · Rail2",
        "Spacing or bay count",
        "Tributary widths and load per rail; the last bay may be shorter."
      ],
      [
        "01 · Rails",
        "Lengths, first piece, free/rigid splice",
        "Cut positions, overhangs, continuity, reactions and moments. Rigid splices require an actual moment-transfer detail."
      ],
      [
        "02 · Actions",
        "Gravity, wind and wind direction",
        "Magnitude and sign; pressure/suction reverses Nx."
      ],
      [
        "02 · ULS factors",
        "γG / γQ",
        "ULS actions and stress utilisations, without changing SLS displacements."
      ],
      [
        "02 · SLS factors",
        "γG / γQ",
        "SLS displacements, without changing ULS utilisation."
      ],
      [
        "02 · Vertical transfer",
        "Top only / all connections",
        "Gravity sharing, axial force and location of carrying brackets."
      ],
      [
        "03 · Sections",
        "Shape, H/B/C and thicknesses",
        "Area, inertias, stress, stiffness and manufacturability."
      ],
      [
        "03 · Material",
        "E, fy/f0.2, γM and temper",
        "E affects displacement; fy/γM affects design strength. Confirm material data."
      ],
      [
        "03 · Restrained L",
        "Restrained / full tensor",
        "L curvature assumption and stresses; justify actual restraint."
      ],
      [
        "03–04 · Assembly",
        "Bracket length and assembly offset",
        "Eccentricity e, concrete moment, estimated anchor tension and rail1 insertion."
      ],
      [
        "04 · Anchors",
        "Height, anchor count and pitch",
        "Lever arm and tension/shear estimates per anchor. Does not reduce external e·Vy."
      ],
      [
        "Header · Settings",
        "Units, language, logo and colour",
        "Presentation and report identity; physical results do not change."
      ]
    ],
    "walk": "Guided exercise",
    "steps": [
      "Enter the first plate’s geometry and choose lengths/splices that provide two or more supports for every piece. Check 6,000 × 12,000 mm in elevation.",
      "Change only wind from 0.8 to 1.6 kN/m²: wind contributions double in the linear model. Gravity is unchanged.",
      "Restore 0.8 and increase only ULS γQ: ULS actions increase; SLS displacement is unchanged.",
      "Switch mm → m: 2,000 becomes 2. Geometry and physical actions stay the same.",
      "Increase assembly offset from 25 to 35 mm: e increases by 10 mm and insertion reduces by 10 mm. Inspect concrete moment and estimated anchor tension."
    ]
  },
  "de": {
    "title": "Bildanleitung — wo werden die Werte eingegeben?",
    "intro": "Die Tafeln zeigen Eingabegruppen und deren Wirkung. Die dargestellten Zahlen sind Beispiele; Projekteinstellungen ermöglichen m, cm oder mm sowie N oder kN.",
    "geometry": "01 · Raster und Ausrichtung",
    "fields": [
      "Horizontaler Abstand Z",
      "Anzahl horizontale Felder",
      "Vertikaler Abstand Y",
      "Anzahl vertikale Felder",
      "Abstand Profil2",
      "Fertigungs- / erste Stücklänge"
    ],
    "values": [
      "2 000 mm",
      "3",
      "3 000 mm",
      "4",
      "600 mm",
      "6 000 mm / 0"
    ],
    "geomNotes": [
      "Breite Z = 2 000 × 3 = 6 000 mm",
      "Höhe Y = 3 000 × 4 = 12 000 mm",
      "Orange: Profil1 auf Konsolen; blau: Profil2 zur Bekleidung.",
      "Eine gemeinsame Skalierung für X/Y/Z."
    ],
    "location": "Wo: linke Eingabespalte, Gruppe",
    "loads": "02 · Bekleidungslasten",
    "loadFields": [
      "Eigenlast: 25 kg/m²",
      "Wind: 0,8 kN/m² · Sog",
      "GZT: γG = 1,35 · γQ = 1,50",
      "GZG: γG = 1,00 · γQ = 1,00",
      "Vertikale Abtragung: oben / alle"
    ],
    "flow": [
      "Bekleidung",
      "Profil2",
      "Profil1",
      "Konsolen",
      "Beton"
    ],
    "loadNotes": [
      "GZT → Kräfte, Momente und Ausnutzung η",
      "GZG → Verschiebung uX",
      "Die Vertikalabtragung bestimmt die gewichtstragenden Anschlüsse."
    ],
    "detail": "03–04 · Profile, Konsole und Montage",
    "detailFields": [
      "Konsolenlänge = 160 mm",
      "Montageüberstand a = 25 mm",
      "Profil1 B = 70 mm · Profil2-Tiefe = 30 mm",
      "Konsolenhöhe = 160 mm",
      "2 Anker · vertikaler Abstand 100 mm"
    ],
    "detailNotes": [
      "Gesamtexzentrizität e = 160 + 25 + 30 = 215 mm",
      "Einstecktiefe Profil1 = B − a = 70 − 25 = 45 mm",
      "Grösseres a erhöht e und reduziert die Einstecktiefe.",
      "Ankerhebelarm hängt von Höhe und Abstand ab."
    ],
    "settings": "Kopfzeile · Projekteinstellungen",
    "settingsFields": [
      "Längen: mm / cm / m",
      "Kräfte: kN / N",
      "Firma und Logo: PNG-, JPEG- oder WebP-Bild",
      "Grundfarbe: Firmenfarbe wählen"
    ],
    "settingsNotes": [
      "Gleiche Länge: 1 200 mm = 120 cm = 1,2 m",
      "Gleiche Kraft: 0,8 kN = 800 N",
      "Logo und Farbe erscheinen auch im Bericht.",
      "Projekt speichern, um die Einstellungen zu behalten."
    ],
    "matrix": "Welcher Parameter beeinflusst was?",
    "heads": [
      "Eingabestelle",
      "Wert / Parameter",
      "Zu prüfende Wirkung"
    ],
    "rows": [
      [
        "01 · Konsolen",
        "Abstände und Feldzahlen",
        "Gesamtabmessungen, Auflagerzahl, Spannweiten, Kräfte und Verformungen."
      ],
      [
        "01 · Profil1 / Profil2",
        "Ausrichtung und Aufbau",
        "Lastweg; Vertikale tragen Gewicht axial, Horizontale durch Biegung."
      ],
      [
        "01 · Profil2",
        "Abstand oder Feldzahl",
        "Einflussbreiten und Linienlast; eventuell verkürztes Endfeld."
      ],
      [
        "01 · Profile",
        "Längen, erstes Stück, freier/starrer Stoss",
        "Schnitte, Kragarme, Kontinuität, Reaktionen und Momente. Starre Stösse brauchen ein tatsächliches Übertragungsdetail."
      ],
      [
        "02 · Lasten",
        "Gewicht, Wind und Windrichtung",
        "Grösse und Vorzeichen; Druck/Sog kehrt Nx um."
      ],
      [
        "02 · GZT-Faktoren",
        "γG / γQ",
        "GZT-Kräfte und Spannungsausnutzung, ohne GZG-Verformung zu ändern."
      ],
      [
        "02 · GZG-Faktoren",
        "γG / γQ",
        "GZG-Verformungen, ohne GZT-Ausnutzung zu ändern."
      ],
      [
        "02 · Vertikalabtragung",
        "Nur oben / alle Anschlüsse",
        "Gewichtsverteilung, Normalkraft und tragende Konsolen."
      ],
      [
        "03 · Profile",
        "Form, H/B/C und Dicken",
        "Fläche, Trägheiten, Spannung, Steifigkeit und Herstellbarkeit."
      ],
      [
        "03 · Werkstoff",
        "E, fy/f0,2, γM und Zustand",
        "E beeinflusst Verformung; fy/γM den Bemessungswiderstand. Daten prüfen."
      ],
      [
        "03 · Gehaltenes L",
        "Gehalten / vollständiger Tensor",
        "Krümmungsannahme und Spannungen; tatsächliche Halterung begründen."
      ],
      [
        "03–04 · Montage",
        "Konsolenlänge und Montageüberstand",
        "Hebel e, Moment am Beton, geschätzter Ankerzug und Einstecktiefe Profil1."
      ],
      [
        "04 · Anker",
        "Höhe, Anzahl und Abstand",
        "Hebelarm und Zug-/Querkraftschätzung je Anker. Äusseres Moment e·Vy bleibt unverändert."
      ],
      [
        "Kopfzeile · Einstellungen",
        "Einheiten, Sprache, Logo, Farbe",
        "Darstellung und Berichtsidentität; keine Änderung der physikalischen Ergebnisse."
      ]
    ],
    "walk": "Geführte Übung",
    "steps": [
      "Geometrie der ersten Tafel eingeben; Längen und Stösse so wählen, dass jedes Stück mindestens zwei Auflager hat. In der Ansicht 6 000 × 12 000 mm prüfen.",
      "Nur Wind von 0,8 auf 1,6 kN/m² ändern: Windanteile verdoppeln sich im linearen Modell, Gewicht bleibt gleich.",
      "Auf 0,8 zurückstellen und nur GZT γQ erhöhen: GZT-Kräfte steigen, GZG-Verformung bleibt gleich.",
      "mm → m wechseln: aus 2 000 wird 2. Geometrie und physikalische Lasten bleiben gleich.",
      "Montageüberstand von 25 auf 35 mm erhöhen: e steigt um 10 mm, Einstecktiefe sinkt um 10 mm. Moment am Beton und geschätzten Ankerzug prüfen."
    ]
  }
};

guides.es={
  "title": "Guía ilustrada — ¿dónde introducir los valores?",
  "intro": "Estas láminas reproducen los grupos de entrada y muestran sus efectos. Los valores son ejemplos; los ajustes del proyecto permiten m, cm o mm y N o kN.",
  "geometry": "01 · Retícula y orientaciones",
  "fields": [
    "Separación horizontal Z",
    "Número de vanos horizontales",
    "Separación vertical Y",
    "Número de vanos verticales",
    "Separación F2",
    "Longitud de fabricación / primera pieza"
  ],
  "values": [
    "2000 mm",
    "3",
    "3000 mm",
    "4",
    "600 mm",
    "6000 mm / 0"
  ],
  "geomNotes": [
    "Anchura Z = 2000 × 3 = 6000 mm",
    "Altura Y = 3000 × 4 = 12000 mm",
    "Naranja: F1 sobre ménsulas; azul: F2 hacia el revestimiento.",
    "El dibujo utiliza una escala común X/Y/Z."
  ],
  "location": "Dónde: columna izquierda de datos, grupo",
  "loads": "02 · Acciones sobre el revestimiento",
  "loadFields": [
    "Peso propio: 25 kg/m²",
    "Viento: 0,8 kN/m² · succión",
    "ELU: γG = 1,35 · γQ = 1,50",
    "ELS: γG = 1,00 · γQ = 1,00",
    "Transmisión vertical: arriba / todas"
  ],
  "flow": [
    "Revestimiento",
    "F2",
    "F1",
    "Ménsulas",
    "Hormigón"
  ],
  "loadNotes": [
    "ELU → fuerzas, momentos e índice η",
    "ELS → desplazamiento uX",
    "La transmisión vertical determina qué conexiones soportan el peso."
  ],
  "detail": "03–04 · Perfiles, ménsula y montaje",
  "detailFields": [
    "Longitud de ménsula = 160 mm",
    "Saliente a = 25 mm",
    "B de F1 = 70 mm · profundidad F2 = 30 mm",
    "Altura de ménsula = 160 mm",
    "2 anclajes · separación vertical 100 mm"
  ],
  "detailNotes": [
    "Excentricidad total e = 160 + 25 + 30 = 215 mm",
    "Inserción F1 = B − a = 70 − 25 = 45 mm",
    "Aumentar a incrementa e y reduce la inserción.",
    "El brazo de anclaje depende de altura y separación."
  ],
  "settings": "Cabecera · Ajustes del proyecto",
  "settingsFields": [
    "Longitudes: mm / cm / m",
    "Fuerzas: kN / N",
    "Empresa y logotipo: imagen PNG, JPEG o WebP",
    "Color general: elegir el color de la empresa"
  ],
  "settingsNotes": [
    "Misma longitud: 1200 mm = 120 cm = 1,2 m",
    "Misma fuerza: 0,8 kN = 800 N",
    "El logotipo y el color aparecen también en el informe.",
    "Guardar el proyecto para conservar estos ajustes."
  ],
  "matrix": "¿Qué parámetro influye en cada resultado?",
  "heads": [
    "Dónde introducirlo",
    "Valor / parámetro",
    "Efecto que observar"
  ],
  "rows": [
    [
      "01 · Ménsulas",
      "Separaciones y número de vanos",
      "Dimensiones totales, número de apoyos, luces, esfuerzos y flechas."
    ],
    [
      "01 · F1 / F2",
      "Orientación y configuración",
      "Camino de carga; verticales soportan peso axialmente y horizontales por flexión."
    ],
    [
      "01 · F2",
      "Separación o número de vanos",
      "Anchuras tributarias y carga por línea; último vano posiblemente más corto."
    ],
    [
      "01 · Perfiles",
      "Longitudes, primera pieza y empalme libre/rígido",
      "Cortes, voladizos, continuidad, reacciones y momentos. Un empalme rígido necesita un detalle real."
    ],
    [
      "02 · Acciones",
      "Peso, viento y sentido del viento",
      "Intensidad y signo; presión/succión invierte Nx."
    ],
    [
      "02 · Factores ELU",
      "γG / γQ",
      "Acciones ELU e índices de tensión, sin modificar los desplazamientos ELS."
    ],
    [
      "02 · Factores ELS",
      "γG / γQ",
      "Deformaciones ELS, sin modificar los índices ELU."
    ],
    [
      "02 · Transmisión vertical",
      "Solo arriba / todas las conexiones",
      "Reparto de peso, esfuerzo normal y posición de ménsulas portantes."
    ],
    [
      "03 · Perfiles",
      "Forma, H/B/C y espesores",
      "Área, inercias, tensiones, rigidez y aptitud al plegado."
    ],
    [
      "03 · Material",
      "E, fy/f0,2, γM y estado",
      "E influye en desplazamientos; fy/γM en resistencia de cálculo. Confirmar datos del material."
    ],
    [
      "03 · L arriostrada",
      "Arriostrada / tensor completo",
      "Hipótesis de curvatura y tensiones; justificar el arriostramiento real."
    ],
    [
      "03–04 · Montaje",
      "Longitud de ménsula y saliente",
      "Excentricidad e, momento en hormigón, tracción estimada e inserción de F1."
    ],
    [
      "04 · Anclajes",
      "Altura, número y separación",
      "Brazo de palanca y estimación de tracción/cortante por anclaje. No reduce e·Vy."
    ],
    [
      "Cabecera · Ajustes",
      "Unidades, idioma, logotipo y color",
      "Presentación e informe; no modifican resultados físicos."
    ]
  ],
  "walk": "Ejercicio guiado",
  "steps": [
    "Introducir la geometría de la primera lámina y longitudes/empalmes con al menos dos apoyos por pieza. Comprobar 6000 × 12000 mm en alzado.",
    "Cambiar solo el viento de 0,8 a 1,6 kN/m²: sus contribuciones se duplican en el modelo lineal. El peso permanece igual.",
    "Volver a 0,8 y aumentar solo γQ ELU: aumentan los esfuerzos ELU, sin modificar la deformación ELS.",
    "Cambiar mm → m: 2000 pasa a 2, sin cambiar la geometría ni las acciones físicas.",
    "Aumentar el saliente de 25 a 35 mm: e aumenta 10 mm y la inserción disminuye 10 mm. Revisar el momento en hormigón y la tracción estimada."
  ]
};
