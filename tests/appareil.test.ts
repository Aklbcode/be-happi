// Icône sur l'écran d'accueil : le lien de l'école part avec l'icône sur iPhone, et nulle part ailleurs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adresseApresLecture, lireSysteme, peutInstaller } from '../src/lib/appareil';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI = `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`;
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const G = `${'A'.repeat(30)}~${'b'.repeat(20)}`;
const APP = 'https://exemple.test/be-happi/';
const dans = { ios: true, installee: false, lancement: true };

test('iPhone, iPad (qui se dit Mac), Android, ordinateur', () => {
  assert.equal(lireSysteme(SAFARI, 5), 'ios');
  assert.equal(lireSysteme(MAC, 5), 'ios');
  assert.equal(lireSysteme(MAC, 0), 'autre');
  assert.equal(lireSysteme(ANDROID, 5), 'android');
});

test('navigateur qui sait poser l’icône', () => {
  assert.equal(peutInstaller(SAFARI, 'ios'), true);
  assert.equal(peutInstaller(MAC, 'ios'), true);
  assert.equal(peutInstaller(`${IPHONE} CriOS/140.0 Mobile/15E148 Safari/604.1`, 'ios'), false);
  assert.equal(peutInstaller(`${IPHONE} Mobile/15E148`, 'ios'), false, 'page ouverte dans une autre app');
  assert.equal(peutInstaller(ANDROID, 'android'), true);
  assert.equal(peutInstaller(ANDROID.replace('Pixel 8', 'Pixel 8; wv'), 'android'), false);
});

test('iPhone dans Safari : le lien reste, ou revient, dans l’adresse', () => {
  assert.equal(adresseApresLecture(`${APP}?g=${G}`, G, dans), null);
  const revenu = new URL(adresseApresLecture(`${APP}#/locaux`, G, dans)!);
  assert.equal(revenu.searchParams.get('g'), G);
  assert.equal(revenu.hash, '#/locaux');
  assert.equal(adresseApresLecture(APP, null, dans), null, 'démo : rien à garder');
});

test('icône d’iPhone : lien lu puis retiré, et toujours l’accueil au lancement', () => {
  const o = { ...dans, installee: true };
  assert.equal(adresseApresLecture(`${APP}?g=${G}#/locaux`, G, o), APP);
  assert.equal(adresseApresLecture(`${APP}#/locaux`, G, { ...o, lancement: false }), null);
});

test('Android, ordinateur, Teams : le lien disparaît de l’adresse', () => {
  assert.equal(adresseApresLecture(`${APP}?g=${G}#/locaux`, G, { ...dans, ios: false }), `${APP}#/locaux`);
  assert.equal(adresseApresLecture(`${APP}?inTeams=1&g=${G}`, G, dans), `${APP}?inTeams=1`);
});
