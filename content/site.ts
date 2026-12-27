/** Your details. Anything left null shows as "À compléter" on the page. */
export const site = {
  name: null as string | null,
  role: "AI Engineer & Systems Builder",
  promise: "Je transforme des problèmes métier complexes en systèmes intelligents, fonctionnels et déployables.",
  links: [
    { label: "E-mail", href: null as string | null }, // "mailto:..."
    { label: "LinkedIn", href: null as string | null },
    { label: "GitHub", href: null as string | null },
  ],
};

export type Project = { name: string; problem: string; result: string; stack: string; href: string | null };

export const projects: (Project | null)[] = [
  {
    name: "AI Systems Playground",
    problem: "Un CV décrit des compétences. Il ne les prouve pas.",
    result: "Cette page. Un modèle conçoit un système à partir d'un problème, du code le vérifie puis l'exécute, et une personne garde la décision finale.",
    stack: "TypeScript, Next.js, API Claude",
    href: null,
  },
  null,
  null,
];
