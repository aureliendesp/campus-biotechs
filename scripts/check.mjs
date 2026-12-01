import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const readJSON = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const zones = await readJSON('contenus.json');
const assets = await readJSON('assets/images.json');
const game = await readJSON('assets/enigmes.json');
let rooms = 0;
let discoveries = 0;

for (const [id, zone] of Object.entries(zones)) {
  assert.ok(zone.name && zone.tag && Array.isArray(zone.rooms) && zone.rooms.length, `Univers incomplet : ${id}`);
  for (const room of zone.rooms) {
    rooms++;
    assert.ok(room.name && room.subtitle && assets[room.asset], `Lieu incomplet : ${id} / ${room.name}`);
    assert.ok(Array.isArray(room.points), `Fiches manquantes : ${room.name}`);
    if (room.entry) {
      assert.ok(room.entry.label?.trim(), `Libellé d’entrée manquant : ${room.name}`);
      assert.ok(zone.rooms.some(target => target !== room && target.asset === room.entry.asset), `Destination introuvable : ${room.name}`);
    }
    for (const point of room.points) {
      discoveries++;
      assert.ok(point.title && (point.body || point.issue || point.solution), `Fiche vide : ${room.name}`);
      if (point.term) assert.ok(point.definition, `Définition absente : ${point.title}`);
      for (const axis of ['x', 'y']) {
        if (point[axis] !== undefined) assert.ok(Number.isFinite(point[axis]) && point[axis] >= 0 && point[axis] <= 100, `Position invalide : ${point.title}`);
      }
    }
  }
}
for (const id of ['campus', 'campus_extension', 'campus_third_parvis', 'campus_igem']) assert.ok(assets[id], `Parvis manquant : ${id}`);
for (const [id, path] of Object.entries(assets)) {
  assert.match(path, /^images\/[a-zA-Z0-9_\-]+\.(png|webp|jpe?g)$/u, `Chemin invalide : ${id}`);
  assert.ok((await stat(new URL(path, root))).isFile(), `Image absente : ${path}`);
  const exactNames = await readdir(new URL('images/', root));
  assert.ok(exactNames.includes(path.slice('images/'.length)), `Casse incorrecte : ${path}`);
}
const html = await readFile(new URL('index.html', root), 'utf8');
for (const match of html.matchAll(/(?:src|href)="(\.\/[^"?#]+)(?:[?#][^"]*)?"/gu)) {
  assert.ok((await stat(new URL(match[1], root))).isFile(), `Fichier absent : ${match[1]}`);
}
console.log(`${Object.keys(zones).length} univers · ${rooms} lieux · ${discoveries} fiches · ${Object.keys(assets).length} références d’images : OK`);

assert.ok(Number.isInteger(game.pointsPerBadge) && game.pointsPerBadge > 0, 'Barème du jeu invalide');
const expectedChallenges = [...Object.keys(zones), 'igem'].sort();
assert.deepEqual(game.challenges.map(challenge => challenge.id).sort(), expectedChallenges, 'Une énigme par pavillon');
for (const challenge of game.challenges) {
  const { id, asset, title, badge, type, scenario, question, items, answer, clue, hint, explanation } = challenge;
  assert.ok([title, badge?.name, badge?.mark, scenario, question, hint, explanation].every(text =>
    typeof text === 'string' && text.trim()), `Énigme incomplète : ${id}`);
  assert.ok(['choice', 'multiple', 'order'].includes(type), `Type d’énigme inconnu : ${id}`);
  assert.ok(items.length >= 2 && new Set(items).size === items.length &&
    items.every(item => typeof item === 'string' && item.trim()), `Choix invalides : ${id}`);
  assert.ok(answer.length > 0 && new Set(answer).size === answer.length &&
    answer.every(index => Number.isInteger(index) && index >= 0 && index < items.length), `Réponse invalide : ${id}`);
  if (type === 'choice') assert.equal(answer.length, 1, `Une seule réponse attendue : ${id}`);
  if (type === 'multiple') assert.ok(answer.length >= 2 && answer.length < items.length, `Sélection invalide : ${id}`);
  if (type === 'order') assert.equal(answer.length, items.length, `Ordre incomplet : ${id}`);
  if (id === 'igem') {
    assert.equal(asset, 'campus_igem', 'L’énigme iGEM se joue sur son parvis');
  } else {
    const room = zones[id].rooms.find(place => place.asset === asset);
    assert.ok(room?.points.some(point => point.title === clue), `Lieu ou fiche d’indice introuvable : ${id}`);
  }
  if (badge.image) {
    assert.match(badge.image, /^images\/[a-zA-Z0-9_\-/]+\.(webp|png|jpe?g|svg)$/u, `Image de badge invalide : ${id}`);
    assert.ok((await stat(new URL(badge.image, root))).isFile(), `Image de badge absente : ${id}`);
  }
}
console.log(`${game.challenges.length} énigmes · ${game.challenges.length * game.pointsPerBadge} points : OK`);
