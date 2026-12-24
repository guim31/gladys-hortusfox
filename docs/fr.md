# HortusFox

Retrouvez vos plantes et vos tâches de jardin [HortusFox](https://www.hortusfox.com)
dans Gladys : quelles plantes ont soif, quelles tâches sont à faire, dans
chaque lieu de la maison et du jardin. Un appui sur le tableau de bord
enregistre un arrosage, une scène marque le jardin arrosé quand l'électrovanne
se ferme, une autre rappelle les tâches du jour.

> **Vos retours sont les bienvenus.** Cette intégration a été testée sur un
> vrai HortusFox (image Docker `ghcr.io/danielbrendel/hortusfox-web`,
> version 6.4, décembre 2026), pas encore au quotidien. Si quelque chose ne
> fonctionne pas comme décrit, dites-le sur le
> [forum Gladys](https://community.gladysassistant.com) ou dans les
> [issues](https://github.com/guim31/gladys-hortusfox/issues).

## Ce qu'il vous faut

- Gladys Assistant 5.1.0 ou plus récent.
- Un **HortusFox auto-hébergé**, joignable depuis Gladys.
- Une **clé d'API** de l'espace de travail. Dans HortusFox, en
  administrateur : **Admin** → onglet **API** → ajoutez une clé, et copiez-la
  (32 caractères). Si HortusFox le demande, activez aussi l'API à cet endroit.

## Installation

1. Dans Gladys, **Intégrations** → installez **HortusFox**.
2. Dans l'écran **Configuration**, renseignez :
   - **Adresse** : l'adresse de HortusFox, par exemple
     `http://192.168.1.20:8080`, ou `https://plantes.example.org` derrière un
     proxy inverse (un préfixe de chemin comme `/hortusfox` est conservé) ;
   - **Clé d'API** : la clé créée dans HortusFox.
3. Options :
   - **Arroser après** : une plante est _à arroser_ quand son dernier arrosage
     date d'au moins ce nombre de jours, de 1 à 30 (7 par défaut). HortusFox
     n'a pas de fréquence d'arrosage par plante : le seuil est le même pour
     toutes ;
   - **Accepter les certificats auto-signés** : pour une adresse en
     `https://` avec un certificat auto-signé, sur votre propre serveur
     seulement ;
   - **Intervalle de rafraîchissement** : de 1 à 30 minutes (5 par défaut).
     Minuit est toujours suivi à l'heure, quel que soit l'intervalle ;
   - **Langue des noms de fonctionnalités** : les noms donnés aux
     fonctionnalités à l'ajout d'un appareil (français par défaut).
4. Enregistrez, puis **Tester la connexion** : HortusFox est lu et le nombre
   de plantes, de lieux et de tâches ouvertes s'affiche.
5. Dans l'onglet **Découverte**, ajoutez les appareils voulus.

## Appareils

**HortusFox** (l'espace de travail) a quatre fonctionnalités :

| Fonctionnalité      | Ce qu'elle indique                                                 |
| ------------------- | ------------------------------------------------------------------ |
| `Plantes à arroser` | plantes des lieux actifs dont le dernier arrosage est assez ancien |
| `Tâches du jour`    | tâches ouvertes dont l'échéance est aujourd'hui                    |
| `Tâches en retard`  | tâches ouvertes dont l'échéance est passée                         |
| `Tâches ouvertes`   | toutes les tâches non faites, avec ou sans échéance                |

**HortusFox _lieu_**, un par lieu actif de HortusFox (salon, balcon,
serre…), en a trois :

| Fonctionnalité                | Ce qu'elle indique                                             |
| ----------------------------- | -------------------------------------------------------------- |
| `Plantes à arroser`           | plantes du lieu dont le dernier arrosage est assez ancien      |
| `Plantes`                     | plantes du lieu (les plantes archivées sont exclues)           |
| `Plus vieil arrosage (jours)` | jours depuis l'arrosage de la plante la plus assoiffée du lieu |

Une plante **sans date d'arrosage** dans HortusFox compte comme plante, jamais
comme _à arroser_ : arrosez-la une fois (ou saisissez la date) pour la suivre.
Les jours et « aujourd'hui » sont des jours calendaires, dans le fuseau horaire
de Gladys. L'API de HortusFox ne rattache pas les tâches à un lieu : elles ne
sont comptées que sur l'espace de travail.

## Tableau de bord

Le widget **Plantes et tâches** affiche deux tuiles (plantes à arroser,
tâches dues), la liste des plantes les plus assoiffées avec leurs jours sans
eau et leur lieu, puis les tâches en retard et celles du jour, et jusqu'à
quatre boutons : un appui sur une plante enregistre un arrosage maintenant, un
appui sur une tâche la marque comme faite. Choisissez un appareil de lieu dans
les réglages du widget pour ne voir que ses plantes ; les tâches et les
boutons peuvent aussi y être masqués.

Les compteurs peuvent aussi aller sur le tableau de bord comme toute
fonctionnalité d'appareil.

## Scènes

### Déclencheurs

- **Plante HortusFox à arroser** : une plante a atteint l'intervalle
  d'arrosage depuis son dernier arrosage, une fois par arrosage (arrosée de
  nouveau, elle est annoncée de nouveau quand elle sèche). Filtres : le lieu (un appareil de lieu ; l'appareil de l'espace HortusFox ne correspond à aucune plante), le nom de la plante. Informations transmises aux
  actions : la plante, son numéro, son lieu, les jours depuis son arrosage,
  la date de cet arrosage.
- **Tâche HortusFox à faire** : une tâche ouverte a atteint son échéance, ou
  a été créée déjà échue, une fois par échéance. Filtre : le titre de la
  tâche. Informations : la tâche, son numéro, sa description, son échéance,
  si elle est en retard.

Ce qui est déjà à arroser ou à faire au premier démarrage est connu, pas
nouveau : rien ne se déclenche pour cela. Un redémarrage n'annonce rien deux
fois.

### Actions

- **Marquer une plante HortusFox arrosée** : règle le dernier arrosage d'une
  plante sur maintenant. Indiquez le **nom** de la plante tel qu'écrit dans
  HortusFox (majuscules et accents ignorés) ou son **numéro** (`#12`, le
  numéro dans l'adresse de la page de la plante). Le champ accepte les
  variables de scène. Résultats : la plante, son numéro, son lieu.
- **Marquer un lieu HortusFox arrosé** : règle le dernier arrosage de toutes
  les plantes d'un appareil de lieu sur maintenant. Résultats : le lieu, le
  nombre de plantes arrosées.
- **Marquer une tâche HortusFox faite** : coche une tâche ouverte, comme sa
  case dans HortusFox. Comme là-bas, une tâche récurrente cochée n'est plus replanifiée par HortusFox (sa récurrence est conservée : décochez-la dans HortusFox pour la relancer). Indiquez le
  **titre** de la tâche ou son **numéro**. Résultats : la tâche, son numéro.

### Idées de scènes

- Quand l'électrovanne du jardin se ferme, lancer **Marquer un lieu HortusFox
  arrosé** sur le jardin.
- **Plante HortusFox à arroser** : envoyer un message avec la plante et son
  lieu.
- À 8 h, si `Tâches du jour` est supérieur à 0, l'annoncer sur l'enceinte.
- Un tag NFC sur l'arrosoir lance **Marquer une plante HortusFox arrosée**
  avec `Monstera`.

## Dépannage

- **« HortusFox ne répond pas »** : vérifiez l'adresse et le port depuis la
  machine de Gladys (l'adresse ouvre HortusFox dans un navigateur).
- **« Clé d'API refusée »** : la clé a été supprimée, désactivée ou mal
  saisie. Vérifiez-la dans HortusFox (Admin, API).
- **« Aucune API HortusFox à cette adresse »** : l'adresse répond, mais pas
  avec l'API de HortusFox : vérifiez le port.
- **« L'adresse redirige »** : saisissez l'adresse en `https://`, ou corrigez
  le préfixe de chemin derrière un proxy inverse (HortusFox renvoie les
  chemins inconnus vers sa page de connexion).
- **Une plante manque** : les plantes d'un lieu inactif et les plantes
  archivées (historique) sont exclues par HortusFox.
- Logs : `LOG_LEVEL=debug` sur le conteneur montre chaque lecture.

## Limites

- HortusFox est lu toutes les 1 à 30 minutes (et à minuit) : un changement
  fait dans HortusFox apparaît dans Gladys dans ce délai.
- L'intégration lit les plantes, les lieux et les tâches, enregistre des
  arrosages et coche des tâches : elle ne crée et ne supprime rien.
- Le seuil d'arrosage est le même pour toutes les plantes : HortusFox n'a pas
  de fréquence d'arrosage par plante.
- HortusFox écrit des dates sans fuseau horaire : l'intégration les lit dans
  le fuseau de Gladys, qui doit être celui de HortusFox (`APP_TIMEZONE`).
- Chaque lecture fait deux requêtes ; arroser un lieu en fait une par plante.
- Gladys ne garde aucune donnée HortusFox hors de
  `/data/hortusfox-state.json` (les plantes et tâches déjà annoncées aux
  scènes).
- Sans lien avec HortusFox.
