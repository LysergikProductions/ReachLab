// Positions, heights and source URLs come from the shared guide definition.
const checks = ['Données concordantes', 'Écarts', 'Mesures à vérifier']
const machines = {
  '7500': {
    title: '7500 · Chariot à mât rétractable',
    intro: 'Sur le 7500, le mât reste vertical. Deux bras en ciseaux avancent le tablier et les fourches s’inclinent sur celui-ci. Explorez les étapes du levage, puis observez comment les fourches dépassent les galets avant.',
    modes: ['Position basse', 'Levée libre', 'Palettier', 'Levée maximale'],
    note: 'Même replié, le mât de 3,327 m dépasse le haut de la porte du quai. Pendant la levée libre, les fourches montent sans augmenter la hauteur du mât. Le mât commence à se déployer au-delà de 2,083 m de levage.',
    parts: [
      ['Mât triplex', 'Les montants intermédiaires parcourent la moitié de la distance parcourue par les montants intérieurs. Le poste de conduite et le toit de protection restent fixés au châssis.'],
      ['Tablier rétractable', 'La touche E déploie les bras en ciseaux et la touche Q les replie. Les touches Z et X font pivoter le porte-fourches autour d’un axe de la tête mobile. Le mât reste vertical.'],
      ['Galets de charge en tandem', 'Sous chaque longeron, deux galets partagent un balancier. Dans le calcul des forces au sol, chaque paire forme un seul appui situé à 1 578 mm devant l’axe de direction arrière.'],
      ['Groupe motopropulseur', 'La batterie de 36 V se trouve derrière le mât. À l’arrière, une roue motrice assure la traction à côté d’une petite roue libre. Pour braquer d’une butée à l’autre, il faut faire six tours de volant avec le pommeau.']
    ],
    anatomy: 'Le 7500 peut faire varier la distance entre la charge et les appuis avant sans se déplacer. Suivez le mouvement du tablier dans la vue de dessus ci-dessous.',
    audit: [
      'La ligne R45TT avec compartiment de batterie de 460 mm indique une levée de 7 645 mm, un mât replié de 3 327 mm et une hauteur déployée de 8 560 mm. Le modèle reprend aussi la masse publiée de 2 922 kg sans batterie.',
      'Le dessin de côté indique une extension de 578 mm, une inclinaison de 4,5° vers le haut et une hauteur minimale de 76 mm. ReachLab utilise 577 mm, 4° et 55 mm. Les deux prévoient 3° vers le bas. L’arrondissement peut expliquer l’écart de 1 mm d’extension.',
      'Mesurez la hauteur des fourches à l’horizontale en butée basse, l’inclinaison maximale et la distance jusqu’à chaque axe de galet. La cote B semble aller jusqu’au galet le plus proche. Le modèle mesure la distance jusqu’au milieu de la paire.'
    ],
    sources: [
      ['Fiche technique du chariot à simple profondeur', 'Toyota Material Handling International · p. 2 à 3. Dessin des fourches, de l’écartement des galets, de l’inclinaison et de l’extension.'],
      ['Tableau des mâts R45TT', 'Même fiche · p. 5. Repérez la ligne de 7 645 mm pour la batterie de 460 mm. La page 7 indique les vitesses de levage et de déplacement.'],
      ['Poste de conduite', 'Raymond, série 7000 · p. 11. Aménagement du poste et commandes.'],
      ['Mécanisme d’extension', 'Raymond, série 7000 · p. 17. Comparez le mécanisme à ciseaux simples à celui du modèle.'],
      ['Galerie de photos du 7500', 'Raymond · Universal Stance. Longerons, mât, poste de conduite et éléments de traction.'],
      ['Gros plan sur les instruments', 'Raymond · Afficheur intégré à la traverse du mât.']
    ]
  },
  '4250': {
    title: '4250 · Chariot à contrepoids',
    intro: 'Le mât entier bascule sur des pivots près du sol. Le toit de protection détermine d’abord la hauteur du chariot, puis le dosseret de charge le dépasse. Essayez les commandes de levage et voyez comment les deux moteurs avant font tourner le chariot.',
    modes: ['Position basse', 'Levée libre', 'Changement d’étage', 'Levée maximale'],
    note: 'À 0,889 m de levage, le dosseret atteint le sommet du mât replié. À 1,016 m, il atteint le toit de protection. Ensuite, le dosseret détermine la hauteur totale, même avant que les montants commencent à se déployer.',
    parts: [
      ['Mât inclinable', 'La touche Z relève la pointe des fourches et la touche X l’abaisse. Le mât entier pivote autour d’un axe bas entre les roues motrices avant. La face verticale des fourches décrit un arc de cercle.'],
      ['Dosseret de charge', 'Le dosseret dépasse le dessus des fourches de 1 219 mm. Le déplacement latéral du tablier entraîne à la fois le dosseret et les deux fourches. Ce tablier ne se déploie pas vers l’avant.'],
      ['Roues motrices avant', 'Les deux roues motrices sont sur le même axe. La roue intérieure ralentit quand les roues arrière braquent. Dans un virage assez serré, les roues motrices tournent en sens opposés.'],
      ['Toit de protection fixe', 'Le sommet du toit se trouve à 2 235 mm du sol, au-dessus du mât replié. Le toit reste fixé au châssis quand le mât s’incline ou se déploie.']
    ],
    anatomy: 'La masse derrière les roues motrices fait contrepoids à la charge. Les roues avant assurent la traction et les roues arrière dirigent le chariot. Braquez les roues arrière dans le schéma ci-dessous pour comparer les commandes des moteurs.',
    audit: [
      'La ligne C40 à mât triplex indique un mât replié de 2 108 mm, une levée libre de 889 mm et une hauteur maximale de 5 994 mm, dosseret compris. L’empattement de 1 349 mm et la longueur de 1 875 mm jusqu’à la face des fourches tiennent compte du tablier à déplacement latéral.',
      'Le dessin de la série situe le dessus des fourches abaissées à 51 mm du sol. Le modèle utilise 55 mm. Le changement d’étage hydraulique à 1 395 mm et la course des montants de 3 380 mm sont des estimations. Le plan coté seul ne permet pas d’établir l’ordre de fonctionnement des vérins.',
      'Le manuel d’entretien décrit une coupure de courant à l’un des moteurs entre 41° et 67° de braquage, puis une commande d’inversion. Comparez le courant du moteur à la vitesse de la roue. La roue peut continuer à tourner quand le moteur ne fournit plus de puissance.'
    ],
    sources: [
      ['Dimensions et rendement du 4250', 'Raymond, série 4000 · p. 2. Consultez la colonne 4250 C40 et la première ligne TT. Les tableaux du 4150 sont distincts.'],
      ['Commande des moteurs en virage', 'Manuel Raymond 1193671B · tableau 8-3, p. 8-7. Copie numérisée par un tiers sur Scribd. Une connexion au site peut être nécessaire.'],
      ['Galerie de photos du 4250', 'Raymond · Mât inclinable, commandes et groupe motopropulseur.'],
      ['Chariots à contrepoids à conducteur debout', 'Raymond, série 4000 · p. 7. Poste de conduite et équipement en option.'],
      ['Roues motrices avant', 'Raymond · Les deux roues motrices avant, vues du côté des fourches.'],
      ['Roues directrices arrière', 'Raymond · Deux roues directrices sur un pivot commun.']
    ]
  }
}

export function frenchMachine(id, source) {
  const d = machines[id]
  return {
    ...source, ...d,
    modes: source.modes.map(([height], i) => [height, d.modes[i]]),
    parts: source.parts.map(([x, y], i) => [x, y, ...d.parts[i]]),
    audit: d.audit.map((text, i) => [checks[i], text]),
    sources: source.sources.map(([, , url], i) => [...d.sources[i], url])
  }
}
