# Newthom Calculator (PWA)

Refonte web de l'application Processing `Newthom_Calculator_v14` : choix du gain et du temps de pose à partir de poses tests.

## Essayer en local

```
npm start      # http://localhost:8173
npm test       # calculs et format CSV
```

Aucune dépendance à installer, aucune compilation.

## Publier sur GitHub Pages

1. Créer un dépôt GitHub et y pousser ce dossier (l'ancienne application est exclue par `.gitignore`).
2. Dans le dépôt : **Settings → Pages → Deploy from a branch**, branche `main`, dossier `/docs`.

## Organisation

- `docs/` : l'application publiée. Les calculs sont dans `docs/js/calc.js`.
- `tests/` : tests Node.
- Tout nouveau fichier de l'application doit être ajouté à la liste `FILES` de `docs/sw.js`.
