// Sur quel appareil l'app est-elle ouverte, et est-elle déjà sur l'écran d'accueil ?
//
// Sur iPhone et iPad, l'icône de l'écran d'accueil ne voit rien de ce que Safari a gardé. On fait donc
// voyager le lien de l'école dans l'icône : sans manifeste (voir index.html), iOS enregistre l'adresse
// affichée, et google.ts y laisse « ?g=… » tant que l'app est dans le navigateur.

import { useEffect, useState } from 'react';

export type Systeme = 'ios' | 'android' | 'autre';

/** Le système d'après le navigateur. Un iPad se présente comme un Mac, mais avec un écran tactile. */
export function lireSysteme(ua: string, touches = 0): Systeme {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touches > 1)) return 'ios';
  return /Android/i.test(ua) ? 'android' : 'autre';
}

/**
 * Le navigateur sait-il poser une icône qui marche ? iPhone : Safari seulement (pas Chrome, Edge, ni la
 * page ouverte à l'intérieur d'une autre app). Android : tout sauf une page à l'intérieur d'une autre app.
 */
export function peutInstaller(ua: string, systeme: Systeme): boolean {
  if (systeme === 'ios') return /Version\/[\d.]+.*Safari\//.test(ua) && !/CriOS|EdgiOS|FxiOS|OPiOS|OPT\/|DuckDuckGo|GSA\/|Teams/i.test(ua);
  return systeme === 'android' && !/; wv\)|Teams/i.test(ua);
}

const UA = typeof navigator === 'undefined' ? '' : navigator.userAgent;

export const systeme = (): Systeme => lireSysteme(UA, typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints);
export const bonNavigateur = (): boolean => peutInstaller(UA, systeme());

/** L'app est-elle ouverte depuis l'écran d'accueil (installée) ? */
export const appInstallee = (): boolean =>
  typeof window !== 'undefined' && (!!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

/**
 * L'adresse à afficher une fois « ?g=… » lu (null : ne rien changer).
 * - iPhone, dans le navigateur : le lien reste (ou revient) dans l'adresse, pour partir avec l'icône.
 * - Ailleurs : il disparaît de l'adresse. Icône d'iPhone : on oublie aussi l'écran où elle a été créée,
 *   pour toujours commencer par l'accueil (l'horaire du prof).
 */
export function adresseApresLecture(href: string, g: string | null, o: { ios: boolean; installee: boolean; lancement: boolean }): string | null {
  const u = new URL(href);
  if (g && o.ios && !o.installee && !u.searchParams.has('inTeams')) {
    if (u.searchParams.get('g') === g) return null;
    u.searchParams.set('g', g);
  } else {
    u.searchParams.delete('g');
    if (o.ios && o.installee && o.lancement) u.hash = '';
  }
  const apres = u.toString();
  return apres === href ? null : apres;
}

// ---------- Bouton « Installer » d'Android (Chrome, Edge, Samsung) ----------

interface Invitation extends Event {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let invitation: Invitation | null = null;
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());

if (typeof window !== 'undefined' && systeme() === 'android') {
  // L'événement arrive une seule fois, tôt : on le garde pour le bouton du guide.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    invitation = e as Invitation;
    prevenir();
  });
}

/** La fonction qui ouvre la fenêtre d'installation d'Android ; null si le navigateur n'en propose pas. */
export function useInstallation(): (() => Promise<boolean>) | null {
  const [i, setI] = useState(invitation);
  useEffect(() => {
    const f = () => setI(invitation);
    abonnes.add(f);
    f();
    return () => {
      abonnes.delete(f);
    };
  }, []);
  if (!i) return null;
  return async () => {
    await i.prompt();
    const { outcome } = await i.userChoice;
    invitation = null; // une invitation ne sert qu'une fois
    prevenir();
    return outcome === 'accepted';
  };
}
