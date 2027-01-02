// Version « Google Sheets » de La Tour : les listes vivent dans un Google Sheet privé, derrière un
// petit script Google (google/Code.gs). Pas de compte Microsoft à inscrire : dans Teams, l'app
// demande à Teams l'adresse du prof connecté et l'envoie au script avec une clé secrète.
// Le script ne répond qu'aux profs de l'onglet Profs (ou de l'onglet Roles).
//
// Les réglages (adresse du script et clé) arrivent par l'adresse de l'onglet Teams :
//   https://aklbcode.github.io/be-happi/?inTeams=1&g=<ID du script>~<clé>
// Ils ne sont jamais écrits dans le code public.
// La clé peut manquer (« ?g=<ID du script> », adresse courte) : le script n'accepte alors que la
// connexion par code reçu par mail, et les demandes qui portent une session ouverte ainsi.
//
// Pour que tout le reste de l'app marche sans changer, ce module répond aux appels Microsoft Graph
// comme le ferait SharePoint (même principe que la simulation), en lisant et écrivant dans le Sheet.

import { adresseApresLecture, appInstallee, systeme } from '../lib/appareil';

export interface ReglagesGoogle {
  script: string; // ID du déploiement (…/macros/s/<ID>/exec)
  cle: string; // '' : lien sans clé
}

const CLE_STOCKAGE = 'latour-google';
const FORME = /^([A-Za-z0-9_-]{20,})(?:~([A-Za-z0-9_-]{16,}))?$/;

/** « ID~clé » ou « ID » seul → réglages ; null si mal formé. */
export function lireParametre(texte: string | null | undefined): ReglagesGoogle | null {
  const m = FORME.exec((texte ?? '').trim());
  return m ? { script: m[1], cle: m[2] ?? '' } : null;
}

/** Réglages → « ID~clé », ou « ID » sans clé. */
export const ecrireParametre = (r: ReglagesGoogle): string => (r.cle ? `${r.script}~${r.cle}` : r.script);

let reglages: ReglagesGoogle | null = null;

(function demarrer() {
  if (typeof window === 'undefined') return;
  try {
    const u = new URL(window.location.href);
    const r = lireParametre(u.searchParams.get('g'));
    try {
      if (r) window.localStorage.setItem(CLE_STOCKAGE, ecrireParametre(r));
      reglages = r ?? lireParametre(window.localStorage.getItem(CLE_STOCKAGE));
    } catch {
      reglages = r; // pas de stockage : valable pour cette visite
    }
    // Sur iPhone, le lien reste dans l'adresse pour partir avec l'icône de l'écran d'accueil.
    const apres = adresseApresLecture(window.location.href, reglages && ecrireParametre(reglages), {
      ios: systeme() === 'ios',
      installee: appInstallee(),
      lancement: (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type !== 'reload',
    });
    if (apres) window.history.replaceState(window.history.state, '', apres);
  } catch {
    reglages = null;
  }
})();

/**
 * Relie l'app au Sheet avec le lien reçu (collé à la main) : utile sur iPhone, où l'app ajoutée à
 * l'écran d'accueil ne voit pas ce que Safari a gardé. Renvoie false si le texte n'est pas un lien d'IPES App.
 */
export function relierAvecLien(texte: string): boolean {
  const t = texte.trim();
  let r = lireParametre(t);
  if (!r) {
    try {
      r = lireParametre(new URL(t).searchParams.get('g'));
    } catch {
      r = null;
    }
  }
  if (!r) return false;
  try {
    window.localStorage.setItem(CLE_STOCKAGE, ecrireParametre(r));
  } catch {
    return false;
  }
  reglages = r;
  return true;
}

/** Le lien à ouvrir dans un autre navigateur : l'adresse de l'app et ses réglages. */
export const lienComplet = (): string => `${window.location.origin}${window.location.pathname}${reglages ? `?g=${ecrireParametre(reglages)}` : ''}`;

/** La Tour lit-elle un Google Sheet ? */
export const googleActif = (): boolean => !!reglages;

/** Pour les tests. */
export function utiliserReglagesGoogle(r: ReglagesGoogle | null, envoi?: Envoi, mail?: string, s?: Session | null): void {
  reglages = r;
  if (envoi) envoyer = envoi;
  if (mail !== undefined) mailForce = mail;
  sessionTest = s;
  connexion = null;
  etat = null;
  promesse = null;
  identite = null;
  dernier = null;
  attente = 'non';
}

// ---------- Appels au script ----------

type Envoi = (url: string, corps: string) => Promise<any>;

let envoyer: Envoi = async (url, corps) => {
  // text/plain : pas de requête préalable (CORS), le script Google l'accepte telle quelle.
  const r = await fetch(url, { method: 'POST', body: corps, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
  if (!r.ok) throw new Error(`Script Google ${r.status}`);
  return r.json();
};

export const MESSAGE_RESEAU = 'Pas de connexion au Google Sheet pour le moment. Nouvel essai dans un instant.';

/** « Load failed » (iPhone), « Failed to fetch » (Chrome), « NetworkError » (Firefox) : le réseau, pas le script. */
export function erreurReseau(e: unknown): boolean {
  return e instanceof TypeError || /load failed|failed to fetch|networkerror|network request failed/i.test(String((e as Error)?.message ?? e));
}

/** Erreur du script avec son code (401 clé, 403 inconnu, 404, 409, 412 modifié entre-temps). */
export class ErreurScript extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function script(action: string, donnees: Record<string, unknown> = {}): Promise<any> {
  if (!reglages) throw new ErreurScript(400, 'IPES App n’est pas reliée à un Google Sheet.');
  const mail = await adresse();
  const s = session();
  try {
    return await envoyerAuScript({ action, mail, ...(s ? { session: s.session } : {}), ...donnees }, action === 'lire' || action === 'qui' ? 3 : 1);
  } catch (e) {
    // Pas de session valable (code obligatoire, session retirée dans le Sheet) : on demande un code.
    if (e instanceof ErreurScript && e.status === 401 && e.message === 'SESSION') {
      oublierSession();
      connexion = { mail: mail || s?.mail || '' };
      identite = null;
      throw new ErreurScript(401, 'CONNEXION');
    }
    throw e;
  }
}

async function envoyerAuScript(donnees: Record<string, unknown>, essais: number): Promise<any> {
  if (!reglages) throw new ErreurScript(400, 'IPES App n’est pas reliée à un Google Sheet.');
  const url = `https://script.google.com/macros/s/${reglages.script}/exec`;
  const corps = JSON.stringify({ ...(reglages.cle ? { cle: reglages.cle } : {}), appareil: appareil(), ...donnees });
  // Une lecture qui échoue sur le réseau (téléphone qui sort de veille, Google lent à démarrer) est
  // retentée deux fois. Une écriture, jamais : elle a peut-être été faite.
  let r: any;
  for (let i = 1; ; i++) {
    try {
      r = await envoyer(url, corps);
      // Le script est occupé (beaucoup de monde à 8h) : une lecture attend un peu et réessaie.
      if (Number(r?.status) === 503 && i < essais) {
        await new Promise((ok) => setTimeout(ok, i * 1500));
        continue;
      }
      break;
    } catch (e) {
      if (i >= essais || !erreurReseau(e)) throw erreurReseau(e) ? new ErreurScript(503, MESSAGE_RESEAU) : e;
      await new Promise((ok) => setTimeout(ok, i * 1500));
    }
  }
  const status = Number(r?.status ?? 200);
  if (status >= 400) throw new ErreurScript(status, String(r?.erreur ?? `Erreur ${status}`));
  return r;
}

// ---------- Qui est connecté ? ----------

/** Un numéro au hasard propre à cet appareil (le script note chaque nouvel appareil d'une adresse). */
const nouvelAppareil = (): string => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`).slice(0, 36);
/** Sans stockage (navigation privée, tests) : un numéro pour la durée de la page. */
let appareilPage = '';
function appareil(): string {
  try {
    let a = window.localStorage.getItem('latour-appareil');
    if (!a) {
      a = nouvelAppareil();
      window.localStorage.setItem('latour-appareil', a);
    }
    return a;
  } catch {
    return (appareilPage ||= nouvelAppareil());
  }
}

let mailForce: string | undefined;
let identite: Promise<string> | null = null;

/** L'adresse donnée par Teams (ou par les tests) ; '' hors de Teams. */
async function adresseTeams(): Promise<string> {
  if (mailForce !== undefined) return mailForce;
  identite ??= import('../lib/teams').then((t) => t.indiceConnexion()).then((m) => (m ?? '').toLowerCase());
  const m = await identite;
  if (!m) identite = null;
  return m;
}

/**
 * Qui est connecté : l'adresse de la session ouverte par code, sinon celle de Teams. Hors de
 * Teams et sans session, on demande un code (écran ConnexionCode).
 */
async function adresse(): Promise<string> {
  const s = session();
  if (s) return s.mail;
  const m = await adresseTeams();
  if (!m) {
    connexion = { mail: '' };
    throw new ErreurScript(401, 'CONNEXION');
  }
  return m;
}

// ---------- Connexion par code (hors de Teams) ----------

const CLE_SESSION = 'ipes-session';
interface Session {
  mail: string;
  session: string;
}
let sessionTest: Session | null | undefined;

function session(): Session | null {
  if (sessionTest !== undefined) return sessionTest;
  try {
    const o = JSON.parse(window.localStorage.getItem(CLE_SESSION) ?? 'null');
    return o && typeof o.mail === 'string' && typeof o.session === 'string' ? o : null;
  } catch {
    return null;
  }
}

function garderSession(s: Session | null): void {
  if (sessionTest !== undefined) {
    sessionTest = s;
    return;
  }
  try {
    if (s) window.localStorage.setItem(CLE_SESSION, JSON.stringify(s));
    else window.localStorage.removeItem(CLE_SESSION);
  } catch {
    /* navigation privée : la session ne durera que le temps de la page */
  }
}

function oublierSession(): void {
  garderSession(null);
}

/** Un code est à demander (pas de session, ou session refusée). mail : adresse à proposer. */
let connexion: { mail: string } | null = null;
export const connexionRequise = (): { mail: string } | null => connexion;

/** Une session ouverte par code est-elle en place sur cet appareil ? */
export const sessionOuverte = (): boolean => !!session();

/** L'adresse que Teams donne, pour préremplir l'écran de connexion. */
export const adressePourConnexion = async (): Promise<string> => connexion?.mail || (await adresseTeams().catch(() => ''));

/** Envoie un code à 6 chiffres à cette adresse (si elle fait partie du personnel). */
export async function demanderCode(mail: string): Promise<void> {
  await envoyerAuScript({ action: 'code', mail: mail.trim().toLowerCase() }, 1);
}

/** Échange le code contre une session gardée sur cet appareil. */
export async function validerCode(mail: string, code: string): Promise<void> {
  const m = mail.trim().toLowerCase();
  const r = await envoyerAuScript({ action: 'verifier', mail: m, code: code.replace(/\D/g, '') }, 1);
  if (typeof r.session !== 'string') throw new ErreurScript(500, 'Réponse inattendue du script : mets-le à jour.');
  garderSession({ mail: m, session: r.session });
  connexion = null;
  etat = null;
  promesse = null;
  dernier = null;
}

/** Se déconnecter de cet appareil (ordinateur partagé). */
export function seDeconnecter(): void {
  oublierSession();
  connexion = { mail: '' };
  etat = null;
  promesse = null;
  dernier = null;
}

/** Noms encore libres quand l'adresse n'a pas été reconnue (le prof choisit le sien une fois). */
let choix: { mail: string; libres: string[] } | null = null;
export const choixEnAttente = (): { mail: string; libres: string[] } | null => choix;

/**
 * Un rôle (secrétariat, éducateurs, direction) n'est accepté par le script que depuis un appareil
 * approuvé. « role » : la personne est reconnue comme prof, son rôle attend ; « bloque » : elle n'a
 * que ce rôle, donc rien à afficher tant que l'appareil n'est pas approuvé.
 */
let attente: 'non' | 'role' | 'bloque' = 'non';
export const appareilEnAttente = (): 'non' | 'role' | 'bloque' => attente;

/** Ce que le script sait de la personne connectée (il fait foi : c'est lui qui a reconnu l'adresse). */
export const moiDuScript = (): { nom: string; roles: string[] } | null => (etat ? { nom: etat.moi.nom || '', roles: etat.moi.roles ?? [] } : null);

/** Réserver un local ou du matériel sur une plage d'heures, en une fois (tout ou rien). */
export async function reserverPlageGoogle(liste: string, fields: Record<string, unknown>, fin: number): Promise<string[]> {
  try {
    const r = await script('reserverPlage', { liste, fields, fin });
    return Array.isArray(r.ids) ? r.ids.map(String) : [];
  } finally {
    etat = null; // la prochaine lecture voit la réservation
  }
}

/** La décision de l'éducateur en une seule opération (statut, nouveau local, journal). */
export async function deciderCoursGoogle(demande: Record<string, unknown>): Promise<void> {
  try {
    await script('deciderCours', demande);
  } finally {
    etat = null;
  }
}

/** Les noms encore libres qui contiennent ce texte (3 lettres au moins, 8 réponses au plus). */
export async function chercherNom(texte: string): Promise<string[]> {
  const r = await script('chercher', { texte });
  return Array.isArray(r.noms) ? r.noms.map(String) : [];
}

/** « C'est moi » : relie l'adresse Teams à ce nom dans le Sheet. */
export async function associer(nom: string): Promise<void> {
  const r = await script('associer', { nom });
  if (!r.nom) throw new ErreurScript(404, 'Pas reconnu.');
  choix = null;
  etat = null;
  promesse = null;
  dernier = null;
}

// ---------- Copie des listes ----------

interface ItemG {
  id: string;
  eTag: string;
  createdDateTime?: string;
  lastModifiedDateTime?: string;
  createdBy?: { user?: { displayName?: string; email?: string } };
  lastModifiedBy?: { user?: { displayName?: string } };
  fields: Record<string, unknown>;
}
interface Etat {
  moi: { nom: string; roles: string[] };
  listes: Record<string, { colonnes: string[]; items: ItemG[] }>;
  lu: number;
}

/** Forme compacte du script (une ligne = un tableau de valeurs). */
interface ListeCompacte {
  cols: string[];
  lignes: unknown[][];
}

const SYSTEME = ['ID', 'Version', 'Created', 'CreePar', 'Modified', 'ModifiePar'];

/** Lignes compactes → éléments au format SharePoint (comme le reste de l'app les attend). */
export function deplier(l: ListeCompacte): { colonnes: string[]; items: ItemG[] } {
  const iId = l.cols.indexOf('ID');
  const items = l.lignes.map((r, i): ItemG => {
    const o: Record<string, unknown> = {};
    l.cols.forEach((c, j) => (o[c] = r[j]));
    const id = iId >= 0 ? String(o.ID ?? '') : `L${i + 2}`;
    const fields: Record<string, unknown> = {};
    for (const c of l.cols) if (!SYSTEME.includes(c) && o[c] !== '' && o[c] !== null && o[c] !== undefined) fields[c] = o[c];
    if (o.Created) fields.Created = o.Created;
    const par = String(o.CreePar ?? '');
    return {
      id,
      eTag: `"${id},${o.Version || 1}"`,
      createdDateTime: (o.Created as string) || undefined,
      lastModifiedDateTime: (o.Modified as string) || undefined,
      createdBy: { user: { displayName: par, email: par } },
      lastModifiedBy: { user: { displayName: String(o.ModifiePar ?? '') } },
      fields,
    };
  });
  return { colonnes: l.cols.filter((c) => c && !SYSTEME.includes(c)), items: items.filter((x) => x.id) };
}

let etat: Etat | null = null;
let promesse: Promise<Etat> | null = null;
/** La dernière copie complète reçue et son jeton : si le script répond « rien n'a changé », elle resservira. */
let dernier: { jeton: string; etat: Etat } | null = null;

/** Relit le Sheet si la copie a plus de quelques secondes (un chargement de l'app = une lecture). */
function fraiche(): Promise<Etat> {
  if (etat && Date.now() - etat.lu < 4000) return Promise.resolve(etat);
  promesse ??= (async () => {
    try {
      // Un seul aller-retour : le script renvoie les listes, ou de quoi choisir son nom.
      let r: any;
      try {
        r = await script('lire', dernier ? { connu: dernier.jeton } : {});
      } catch (e) {
        // Ancien script (avant la version rapide) : il répond 403 à une adresse pas encore reliée.
        if (!(e instanceof ErreurScript && e.status === 403)) throw e;
        r = { moi: await script('qui') };
      }
      const moi = r.moi ?? {};
      if (!moi.nom && !(moi.roles ?? []).length) {
        if (moi.appareilEnAttente) {
          attente = 'bloque';
          choix = null;
          throw new ErreurScript(403, 'Cet appareil doit encore être approuvé pour ton rôle.');
        }
        attente = 'non';
        choix = { mail: await adresse(), libres: moi.libres ?? [] };
        throw new ErreurScript(403, 'CHOIX_PROF');
      }
      choix = null;
      attente = moi.appareilEnAttente ? 'role' : 'non';
      const qui = { nom: moi.nom, roles: moi.roles ?? [] };
      // Rien n'a changé depuis la dernière lecture : le script n'a pas renvoyé les listes.
      if (r.inchange && dernier) {
        etat = { moi: qui, listes: dernier.etat.listes, lu: Date.now() };
        return etat;
      }
      const listes: Etat['listes'] = {};
      for (const [nom, l] of Object.entries<any>(r.listes ?? {})) listes[nom] = Array.isArray(l?.lignes) ? deplier(l) : l;
      etat = { moi: qui, listes, lu: Date.now() };
      dernier = typeof r.jeton === 'string' && r.jeton ? { jeton: r.jeton, etat } : null;
      return etat;
    } finally {
      promesse = null;
    }
  })();
  return promesse;
}

const ID_SITE = 'google';
const idListe = (nom: string) => encodeURIComponent(nom);

const prenomDe = (mail: string): string => {
  const p = mail.split('@')[0].split(/[._-]/)[0] ?? '';
  return p.charAt(0).toUpperCase() + p.slice(1);
};

/** Répond à un appel Microsoft Graph comme SharePoint, à partir du Google Sheet. */
export async function repondreGoogle(url: string, init: RequestInit = {}): Promise<{ status: number; corps: unknown }> {
  const u = new URL(url, 'https://graph.microsoft.com/v1.0/');
  const chemin = decodeURIComponent(u.pathname.replace(/^\/v1\.0/, ''));
  const methode = (init.method ?? 'GET').toUpperCase();

  if (chemin === '/me') {
    const mail = await adresse();
    return { status: 200, corps: { givenName: prenomDe(mail), mail, userPrincipalName: mail } };
  }
  if (/^\/sites\/[^/]*:[^/]*$/.test(chemin)) return { status: 200, corps: { id: ID_SITE } };
  if (chemin === `/sites/${ID_SITE}/lists`) {
    const e = await fraiche();
    return { status: 200, corps: { value: Object.keys(e.listes).map((n) => ({ id: idListe(n), displayName: n, name: n })) } };
  }
  const col = new RegExp(`^/sites/${ID_SITE}/lists/([^/]+)/columns$`).exec(chemin);
  if (col) {
    const l = (await fraiche()).listes[col[1]];
    if (!l) return { status: 404, corps: 'liste introuvable' };
    return { status: 200, corps: { value: ['Title', 'Created', ...l.colonnes.filter((c) => c !== 'Title')].map((n) => ({ name: n, displayName: n, hidden: false, readOnly: false })) } };
  }
  const m = new RegExp(`^/sites/${ID_SITE}/lists/([^/]+)/items(?:/([^/]+))?(/fields)?$`).exec(chemin);
  if (!m) return { status: 404, corps: `route inconnue ${methode} ${chemin}` };
  const nom = m[1];
  const corps = init.body ? JSON.parse(String(init.body)) : {};

  if (!m[2] && methode === 'GET') {
    const l = (await fraiche()).listes[nom];
    return l ? { status: 200, corps: { value: l.items } } : { status: 404, corps: 'liste introuvable' };
  }
  try {
    if (!m[2] && methode === 'POST') {
      const r = await script('creer', { liste: nom, fields: corps.fields ?? {} });
      etat?.listes[nom]?.items.push(r.item);
      return { status: 201, corps: r.item };
    }
    if (m[2] && methode === 'DELETE') {
      const etag = (init.headers as Record<string, string> | undefined)?.['If-Match'];
      await script('supprimer', { liste: nom, id: m[2], etag });
      if (etat?.listes[nom]) etat.listes[nom].items = etat.listes[nom].items.filter((x) => x.id !== m[2]);
      return { status: 204, corps: null };
    }
    if (m[2] && methode === 'PATCH' && m[3]) {
      const etag = (init.headers as Record<string, string> | undefined)?.['If-Match'];
      const r = await script('modifier', { liste: nom, id: m[2], fields: corps, etag });
      const it = etat?.listes[nom]?.items.find((x) => x.id === m[2]);
      if (it) {
        Object.assign(it.fields, corps);
        it.eTag = r.eTag;
      }
      return { status: 200, corps };
    }
  } catch (e) {
    if (e instanceof ErreurScript) return { status: e.status, corps: e.message };
    throw e;
  }
  if (m[2] && methode === 'GET') {
    const it = (await fraiche()).listes[nom]?.items.find((x) => x.id === m[2]);
    return it ? { status: 200, corps: it } : { status: 404, corps: 'élément introuvable' };
  }
  return { status: 405, corps: 'non pris en charge' };
}
