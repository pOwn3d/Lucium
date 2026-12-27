# Copie d'essai : ne plus redemander le trousseau à chaque build

## Pourquoi il redemande

Une copie d'essai est signée « ad hoc » (sans identité). Le trousseau de macOS range une telle application sous l'empreinte de son code (`cdhash:`), qui change à chaque build : « Toujours autoriser » ne vaut que pour la build en cours.

Ni une exigence de signature fondée sur l'identifiant, ni un certificat auto-signé n'y changent rien : d'après le code de `securityd` publié par Apple (`ClientIdentification::partitionIdForProcess`, dépôt [apple-oss-distributions/Security](https://github.com/apple-oss-distributions/Security)), seule une identité délivrée par Apple donne un classement par équipe (`teamid:`), stable d'une build à l'autre.

## Une fois

1. Créer un certificat « Apple Development » : dans les réglages de Xcode, onglet des comptes (« Accounts »), bouton « Manage Certificates », puis « + » et « Apple Development ». Ce n'est pas l'identité de distribution (Developer ID), qui ne sert jamais à une copie d'essai.
2. Relever son nom entier : `security find-identity -v -p codesigning`, ligne « Apple Development: … (XXXXXXXXXX) ».

## Le nom de la copie, à la construction

Le trousseau ne regarde pas le nom du `.app` : l'entrée « <nom> Safe Storage » et le dossier de données portent le `productName` du `package.json` rangé dans `app.asar`. Sans précision, `electron-builder` y laisse « Lucium », c'est-à-dire l'entrée du Lucium installé. Une copie « Lucium Essai » construite à la main prend donc :

```bash
-c.productName="Lucium Essai" -c.extraMetadata.productName="Lucium Essai"
```

Les essais de fusibles (`package-drm.mjs --fuse-trial`) ont déjà leur nom (`lucium-essai-…`).

Un profil d'essai gardé d'une copie qui portait encore « Lucium » a ses cookies chiffrés avec la clé de « Lucium » : la copie renommée ne peut pas les lire. **Copier le dossier de ce profil avant de le rouvrir**, et s'attendre à se reconnecter aux sites une fois.

## À chaque build, avant de lancer la copie

```bash
LUCIUM_TRIAL_SIGN_IDENTITY="Apple Development: … (XXXXXXXXXX)" node scripts/sign-trial-copy.mjs "<dossier>/Lucium Essai.app"
```

Le script refuse toute autre sorte d'identité, tout identifiant qui n'est pas celui d'une copie d'essai, toute application rangée dans un dossier `Applications` et toute copie dont le nom dans `app.asar` n'est pas « Lucium Essai … » ou « lucium-essai-… » (« Lucium », un nom absent ou illisible). La première fois, macOS demande l'accès à la clé du certificat (pour `codesign`), puis au trousseau « Lucium Essai Safe Storage » (au lancement) : répondre « Toujours autoriser » aux deux. Les builds suivantes, signées avec le même certificat, ne redemandent pas. Un certificat renouvelé (tous les ans) redemande une fois. Ce déroulement est tiré du code d'Apple et des tests du script ; il n'a pas encore été essayé sur un Mac avec un vrai certificat.

À savoir : « Toujours autoriser » donné à `codesign` vaut pour tout programme lancé sous la même session, qui pourrait alors signer une fausse copie d'essai et lire la clé de l'essai (jamais celle du Lucium installé, rangée sous un autre nom). Répondre « Autoriser » à `codesign` évite cela, au prix d'une question à chaque signature.

L'entrée du trousseau n'est ni effacée ni recréée : le profil d'essai et ses cookies restent lisibles.

Sans la variable, le script ne signe rien et la copie reste ad hoc.
