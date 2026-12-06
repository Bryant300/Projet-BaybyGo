# Installer et démarrer BabyGo

## 1. Vérifier les outils

Dans un terminal :

```powershell
git --version
node --version
npm.cmd --version
```

Chaque commande doit afficher une version.
L’équipe doit convenir d’une même version majeure de Node.js.

_Bryan :_

- Git : 2.52.0.windows.1
- Node.js : 24.19.0
- npm : 11.17.0

## 2. Cloner son fork

Remplacer URL_DE_TON_FORK par l’adresse copiée sur GitHub,
depuis le bouton « Code » de son fork.

```powershell
git clone URL_DE_TON_FORK
cd Projet-BaybyGo
```

Le clonage télécharge le dépôt et son historique.
Le nom du dossier peut varier si le dépôt a été renommé.

## 3. Rejoindre la branche de développement

```powershell
git switch dev
```

Cette commande sélectionne la branche dev.
Si elle est introuvable, demander de l’aide avant de continuer.

## 4. Installer les dépendances

```powershell
cd mon-app
npm.cmd ci
```

Lancer cette commande dans le dossier contenant package.json.
Elle installe les versions enregistrées dans package-lock.json.

Le dossier node_modules n’est pas inclus dans Git :
chaque membre doit installer les dépendances sur son ordinateur.

## 5. Démarrer l’application

```powershell
npm.cmd run dev
```

Ouvrir l’adresse affichée dans le terminal.
Pour arrêter le serveur, appuyer sur Ctrl + C.

## 6. Vérifier la compilation

```powershell
npm.cmd run build
```

Cette commande vérifie TypeScript et génère l’application
dans le dossier dist. Elle ne publie pas le site.

## Problème rencontré : React ou vite/client introuvable

Après le clonage, VS Code peut signaler des modules manquants.

1. Exécuter npm.cmd ci depuis mon-app.
2. Si les erreurs persistent après une installation réussie,
   ouvrir la palette avec Ctrl + Maj + P.
3. Exécuter « TypeScript: Restart TS Server ».

Sous Windows, npm.cmd permet aussi d’éviter le blocage de npm.ps1
par la politique d’exécution PowerShell.
