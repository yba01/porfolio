# AI Systems Playground

Portfolio d'une page. Un problème métier entre, un modèle conçoit un petit système, du code le valide puis l'exécute, et une personne décide.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # règles du moteur
npm run record     # enregistre de vraies exécutions (appels API payants)
```

`npm run record` demande un accès à l'API Claude :

```bash
ant auth login     # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

- `content/site.ts` : nom, liens, projets.
- `content/scenarios.ts` : problèmes et documents d'exemple (fictifs). Relancer `record` après modification.
- `lib/workflow.ts` : blocs disponibles, règles de validation, format du journal d'événements.
- `lib/engine.ts` : conception et exécution, côté serveur uniquement.
- `recordings/` : journaux rejoués par le site. `"source": "mock"` désigne un exemple simulé, affiché comme tel.
