// Secours : d'habitude, le lien part avec l'icône (voir lib/appareil.ts). Si l'icône s'ouvre quand même
// sans lien (ancienne icône d'iPhone, adresse sans « ?g= »), on le colle une fois, au lieu de la démo.

import { useState } from 'react';
import { relierAvecLien } from '../data/google';
import { Tour } from './Marque';

export function CollerLien() {
  const [texte, setTexte] = useState('');
  const [erreur, setErreur] = useState('');
  return (
    <section className="ecran ecran--connexion" aria-label="Relier IPES App">
      <form
        className="pile pile--12 connexion-code"
        onSubmit={(e) => {
          e.preventDefault();
          if (relierAvecLien(texte)) window.location.reload();
          else setErreur('Ce n’est pas le lien d’IPES App. Copie le lien entier reçu par mail ou dans Teams.');
        }}
      >
        <Tour taille={48} />
        <p className="sous-titre">Une dernière étape</p>
        <h1 className="titre-xl">Colle ton lien</h1>
        <p className="texte">Sur l’écran d’accueil, IPES App ne voit pas le lien ouvert dans le navigateur. Copie le lien d’IPES App reçu par mail ou dans Teams, et colle-le ici. Une seule fois.</p>
        <input className="champ champ--grand" type="url" autoCapitalize="none" spellCheck={false} placeholder="https://aklbcode.github.io/be-happi/?g=…" value={texte} onChange={(e) => setTexte(e.target.value)} aria-label="Lien d’IPES App" />
        {erreur && <p className="texte texte--alerte" role="alert">{erreur}</p>}
        <button className="bouton bouton--prim" type="submit" disabled={!texte.trim()}>
          Continuer
        </button>
      </form>
    </section>
  );
}
