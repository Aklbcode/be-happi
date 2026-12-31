// « Mets IPES App sur ton téléphone » : les gestes pour poser l'icône, selon l'iPhone ou l'Android.
// Montré avant la première connexion (sur iPhone, un code demandé dans Safari ne vaut pas pour
// l'icône), puis dans la feuille Moi.

import { useState, type ReactNode } from 'react';
import { lienComplet } from '../data/google';
import { appInstallee, bonNavigateur, systeme, useInstallation } from '../lib/appareil';
import { indiceTeams } from '../lib/reglages';
import { Icon } from './Icon';

/** Téléphone ou tablette, hors de Teams, et pas encore depuis l'icône. */
export const guideUtile = (): boolean => systeme() !== 'autre' && !appInstallee() && !indiceTeams();

export const titreGuide = (): string => {
  const ipad = systeme() === 'ios' && !/iPhone|iPod/i.test(navigator.userAgent);
  return `Mets IPES App sur ton ${ipad ? 'iPad' : 'téléphone'}`;
};

function Etapes({ etapes }: { etapes: ReactNode[] }) {
  return (
    <ol className="guide-etapes">
      {etapes.map((e, i) => (
        <li key={i}>
          <span className="guide-numero" aria-hidden="true">
            {i + 1}
          </span>
          <span className="texte">{e}</span>
        </li>
      ))}
    </ol>
  );
}

/** connecte : la personne utilise déjà l'app dans son navigateur. */
export function GuideTelephone({ connecte }: { connecte: boolean }) {
  const installer = useInstallation();
  const [fait, setFait] = useState(false);
  const ios = systeme() === 'ios';

  if (!bonNavigateur()) return <AutreNavigateur nom={ios ? 'Safari' : 'Chrome'} />;

  if (ios)
    return (
      <>
        <Etapes
          etapes={[
            <>
              Touche <b>Partager</b> <Icon nom="partage" taille={18} /> dans Safari. Tu ne le vois pas ? Touche d’abord les <b>trois points</b> à côté de l’adresse.
            </>,
            <>
              Descends dans la liste et choisis <b>Sur l’écran d’accueil</b>.
            </>,
            <>
              Touche <b>Ajouter</b>, sans rien changer.
            </>,
            <>
              Ouvre la nouvelle icône <b>IPES App</b> et demande ton code là.
            </>,
          ]}
        />
        {connecte && <p className="petit">L’icône te demandera un code une seule fois, même si tu es déjà connecté·e ici.</p>}
      </>
    );

  if (fait)
    return (
      <p className="texte" role="status">
        C’est fait. Ouvre l’icône <b>IPES App</b> sur ton téléphone : elle peut mettre quelques secondes à apparaître.
      </p>
    );
  if (installer)
    return (
      <button type="button" className="bouton bouton--prim" onClick={() => void installer().then(setFait, () => setFait(false))}>
        <Icon nom="telecharger" taille={18} /> Installer l’icône
      </button>
    );
  return (
    <Etapes
      etapes={[
        <>
          Ouvre le menu du navigateur (<b>⋮</b> en haut à droite dans Chrome).
        </>,
        <>
          Choisis <b>Ajouter à l’écran d’accueil</b> ou <b>Installer l’application</b>, puis confirme.
        </>,
        <>
          Ouvre la nouvelle icône <b>IPES App</b>.
        </>,
      ]}
    />
  );
}

/** Page ouverte dans une autre app (mail, Teams…) ou un navigateur qui ne pose pas une bonne icône. */
function AutreNavigateur({ nom }: { nom: string }) {
  const [etat, setEtat] = useState<'' | 'copie' | 'visible'>('');
  const lien = lienComplet();
  async function copier() {
    try {
      await navigator.clipboard.writeText(lien);
      setEtat('copie');
    } catch {
      setEtat('visible');
    }
  }
  return (
    <>
      <p className="texte">
        Pour poser l’icône, ouvre IPES App dans <b>{nom}</b> : copie le lien, ouvre {nom} et colle-le dans la barre d’adresse.
      </p>
      <button type="button" className="bouton bouton--prim" onClick={() => void copier()}>
        <Icon nom={etat === 'copie' ? 'coche' : 'copie'} taille={18} /> {etat === 'copie' ? 'Lien copié' : 'Copier le lien'}
      </button>
      {etat === 'visible' && <input className="champ mono" readOnly value={lien} onFocus={(e) => e.currentTarget.select()} aria-label="Lien d’IPES App" />}
    </>
  );
}
