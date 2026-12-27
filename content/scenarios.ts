export type Scenario = { id: string; label: string; problem: string; inputLabel: string; input: string };

/** Fictional documents. After any change here, run `npm run record`. */
export const scenarios: Scenario[] = [
  {
    id: "emails",
    label: "E-mails clients",
    problem: "Nous recevons 200 e-mails clients par jour et on les trie à la main.",
    inputLabel: "E-mail reçu",
    input: `Objet : Commande 48213, deuxième relance

Bonjour,

J'ai reçu ma cafetière mardi avec la verseuse fendue. J'ai déjà écrit la semaine dernière, sans réponse.
Je reçois du monde samedi et j'en ai vraiment besoin. Pouvez-vous m'en renvoyer une, ou me rembourser les 89,90 € ?

Merci,
Claire Morel`,
  },
  {
    id: "factures",
    label: "Factures fournisseurs",
    problem: "Chaque facture fournisseur est comparée à la commande à la main.",
    inputLabel: "Facture et commande reçues",
    input: `FACTURE F-2291, Papeterie Lenoir
Réf. commande : BC-0774
40 ramettes A4 à 5,20 € : 208,00 €
12 cartouches noires à 31,50 € : 378,00 €
Total HT : 586,00 €

BON DE COMMANDE BC-0774
40 ramettes A4 à 4,60 € : 184,00 €
12 cartouches noires à 31,50 € : 378,00 €
Total HT : 562,00 €`,
  },
  {
    id: "maintenance",
    label: "Demandes de dépannage",
    problem: "Les pannes arrivent par messagerie vocale et personne ne sait lesquelles traiter d'abord.",
    inputLabel: "Message vocal transcrit",
    input: `Oui bonjour, c'est la résidence Les Tilleuls, bâtiment B. L'ascenseur est encore bloqué, au troisième cette fois.
Il n'y a personne dedans, on a vérifié. Mais on a une dame en fauteuil roulant au cinquième qui ne peut plus descendre,
et elle a un rendez-vous médical demain à neuf heures. C'est la troisième panne ce mois-ci.
Rappelez le gardien au 01 99 00 12 34. Merci.`,
  },
];
