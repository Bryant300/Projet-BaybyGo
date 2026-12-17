# INFO01 — Questions fréquentes

## Fichiers

- `src/features/informations/components/FaqItem.tsx`
  Affiche une question et sa réponse avec details et summary.

- `src/features/informations/components/FaqList.tsx`
  Affiche les questions reçues dans la propriété questions.

- `src/features/informations/data/faqData.ts`
  Contient les textes de la FAQ, à valider avec l’équipe.

## Utilisation

Exemple pour un fichier placé directement dans src.
Adapter les chemins d’import si la page est dans un autre dossier.

```tsx
import FaqList from "./features/informations/components/FaqList";
import { faqData } from "./features/informations/data/faqData";
```

Pour afficher toutes les questions :

```tsx
<FaqList questions={faqData} />
```

Pour afficher uniquement les deux premières sur l’accueil :

```tsx
<FaqList questions={faqData.slice(0, 2)} />
```

## Ajouter une question

Ajouter un objet dans faqData.ts avec :

- id : identifiant unique et stable ;
- question : texte de la question ;
- reponse : texte de la réponse.

Aucune modification de FaqList n’est nécessaire.

## Comportement

- Cliquer sur une question affiche ou masque sa réponse.
- Les questions sont accessibles avec Tab et activables avec Entrée.
- Plusieurs réponses peuvent rester ouvertes simultanément.
- Chaque liste possède un identifiant de titre unique grâce à useId.

## Vérifications à effectuer

- [ ] Chaque question affiche la bonne réponse.
- [ ] Une réponse peut être ouverte et refermée.
- [ ] Les questions sont utilisables au clavier.
- [ ] Une sélection de deux questions affiche seulement deux éléments.
- [ ] La liste complète affiche toutes les questions.
- [ ] Le build réussit.

## Reste à faire

- Valider les textes avec l’équipe.
- Appliquer les styles communs.
- Intégrer la FAQ dans l’accueil et la page prévue.
- Vérifier le rendu sur mobile.

Le montage temporaire dans App.tsx sert uniquement aux essais locaux.
