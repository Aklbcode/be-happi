// Version Google Sheets, hors de l'app Teams (lien, onglet « Site web », téléphone) : personne ne dit
// à l'app qui l'ouvre. Le prof tape son adresse de l'école, reçoit un code à 6 chiffres par mail, et
// cet appareil reste reconnu plusieurs mois. Une seule fois par appareil.

import { useEffect, useState } from 'react';
import { useStore } from '../data/store';
import { adressePourConnexion, demanderCode, validerCode } from '../data/google';
import { GuideTelephone, guideUtile, titreGuide } from './GuideTelephone';
import { Tour } from './Marque';

// « Continuer sans l'icône » est retenu : au retour de la boîte mail, on ne remontre pas le guide.
const CLE_GUIDE = 'ipes-guide-passe';
const guidePasse = (): boolean => {
  try {
    return window.localStorage.getItem(CLE_GUIDE) === '1';
  } catch {
    return false;
  }
};

const ADRESSE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Un message lisible pour le prof (le script parle parfois à l'app, pas aux gens). */
function lisible(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/Action inconnue|Adresse inconnue|SESSION/.test(m)) return 'Le script Google doit encore être mis à jour pour la connexion par code. Préviens la personne qui gère IPES App.';
  return m;
}

export function ConnexionCode() {
  const { recharger } = useStore();
  const [mail, setMail] = useState('');
  const [code, setCode] = useState('');
  const [etape, setEtape] = useState<'adresse' | 'code'>('adresse');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [guide, setGuide] = useState(() => guideUtile() && !guidePasse());

  useEffect(() => {
    let actif = true;
    void adressePourConnexion().then((m) => actif && m && setMail((x) => x || m));
    return () => {
      actif = false;
    };
  }, []);

  async function envoyerCode() {
    setEnvoi(true);
    setErreur('');
    try {
      await demanderCode(mail);
      setEtape('code');
      setCode('');
    } catch (e) {
      setErreur(lisible(e));
    } finally {
      setEnvoi(false);
    }
  }

  async function valider() {
    setEnvoi(true);
    setErreur('');
    try {
      await validerCode(mail, code);
      recharger();
    } catch (e) {
      setErreur(lisible(e));
      setEnvoi(false);
    }
  }

  const adresseOk = ADRESSE.test(mail.trim());
  const codeOk = code.replace(/\D/g, '').length === 6;

  if (guide)
    return (
      <section className="ecran ecran--connexion" aria-label={titreGuide()}>
        <div className="pile pile--12 connexion-code">
          <Tour taille={48} />
          <p className="sous-titre">Avant de te connecter</p>
          <h1 className="titre-xl">{titreGuide()}</h1>
          <GuideTelephone connecte={false} />
          <button
            type="button"
            className="lien-action"
            onClick={() => {
              setGuide(false);
              try {
                window.localStorage.setItem(CLE_GUIDE, '1');
              } catch {
                /* rien */
              }
            }}
          >
            Continuer sans l’icône
          </button>
        </div>
      </section>
    );

  return (
    <section className="ecran ecran--connexion" aria-label="Connexion">
      <div className="pile pile--12 connexion-code">
        <Tour taille={48} />
        <p className="sous-titre">Première ouverture sur cet appareil</p>
        <h1 className="titre-xl">{etape === 'adresse' ? 'Bienvenue' : 'Ton code'}</h1>
        {etape === 'adresse' ? (
          <form
            className="pile pile--12"
            onSubmit={(e) => {
              e.preventDefault();
              if (adresseOk && !envoi) void envoyerCode();
            }}
          >
            <p className="texte">Tape ton adresse e-mail de l’école. Tu vas recevoir un code à 6 chiffres pour ouvrir IPES App sur cet appareil.</p>
            <input
              className="champ champ--grand"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="prenom.nom@…"
              value={mail}
              onChange={(e) => setMail(e.target.value)}
              aria-label="Ton adresse e-mail de l’école"
            />
            {erreur && <p className="texte texte--alerte" role="alert">{erreur}</p>}
            <button className="bouton bouton--prim" type="submit" disabled={!adresseOk || envoi}>
              {envoi ? 'Envoi…' : 'Recevoir mon code'}
            </button>
          </form>
        ) : (
          <form
            className="pile pile--12"
            onSubmit={(e) => {
              e.preventDefault();
              if (codeOk && !envoi) void valider();
            }}
          >
            <p className="texte">
              Un code vient de partir vers <b>{mail.trim()}</b>. Ouvre ta boîte mail (pense aux indésirables) et tape-le ici.
            </p>
            <input
              className="champ champ--grand champ--code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]*"
              maxLength={7}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-label="Code à 6 chiffres"
              autoFocus
            />
            {erreur && <p className="texte texte--alerte" role="alert">{erreur}</p>}
            <button className="bouton bouton--prim" type="submit" disabled={!codeOk || envoi}>
              {envoi ? 'Un instant…' : 'Ouvrir IPES App'}
            </button>
            <div className="rangee rangee--entre">
              <button type="button" className="lien-action" onClick={() => { setEtape('adresse'); setErreur(''); }}>
                Changer d’adresse
              </button>
              <button type="button" className="lien-action" disabled={envoi} onClick={() => void envoyerCode()}>
                Renvoyer un code
              </button>
            </div>
          </form>
        )}
        {guideUtile() && (
          <button type="button" className="lien-action" onClick={() => setGuide(true)}>
            {titreGuide()}
          </button>
        )}
        <p className="petit">Une seule fois par appareil : ensuite, IPES App s’ouvre directement. Ni mot de passe, ni rien à installer.</p>
      </div>
    </section>
  );
}
