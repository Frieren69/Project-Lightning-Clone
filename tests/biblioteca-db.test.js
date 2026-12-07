const test = require('node:test');
const assert = require('node:assert/strict');
const { BibliotecaDB } = require('../src/main/biblioteca-db');

test('BibliotecaDB supports game CRUD, stats, and search filtering', () => {
  const db = new BibliotecaDB(':memory:');
  try {
    assert.equal(db.getStats().totalGames, 0);

    const g1 = db.addGame({
      titulo: 'Cyberpunk 2077',
      install_path: 'D:\\Games\\CP2077',
      ruta_ejecutable: 'D:\\Games\\CP2077\\bin\\Cyberpunk2077.exe'
    });
    const g2 = db.addGame({
      titulo: 'Hollow Knight',
      instalado: false
    });

    assert.equal(g1.instalado, true);
    assert.equal(g2.instalado, false);

    const stats = db.getStats();
    assert.equal(stats.totalGames, 2);
    assert.equal(stats.installedGames, 1);

    const filtered = db.listGames({ search: 'cyber' });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, g1.id);

    const updated = db.updateGame(g2.id, { titulo: 'Hollow Knight: Silksong', instalado: true });
    assert.equal(updated.titulo, 'Hollow Knight: Silksong');
    assert.equal(updated.instalado, true);

    assert.equal(db.deleteGame(g1.id), true);
    assert.equal(db.getGame(g1.id), null);
  } finally {
    db.close();
  }
});

test('BibliotecaDB tracks playtime sessions and custom categories', () => {
  const db = new BibliotecaDB(':memory:');
  try {
    const game = db.addGame({ titulo: 'Elden Ring', instalado: true });
    const session = db.startSession(game.id);
    const ended = db.endSession(session.sessionId, 125);

    assert.equal(ended.duration_seconds, 125);
    assert.equal(db.getGame(game.id).playtime_seconds, 125);
    assert.equal(db.getStats().totalPlaytimeSeconds, 125);

    const rpg = db.createCategory('RPG');
    const assigned = db.assignGameCategory(game.id, rpg.id);
    assert.equal(assigned.categories.length, 1);
    assert.equal(assigned.categories[0].nombre, 'RPG');

    assert.equal(db.listGames({ categoryId: rpg.id }).length, 1);

    const unassigned = db.removeGameCategory(game.id, rpg.id);
    assert.equal(unassigned.categories.length, 0);
    assert.equal(db.listGames({ categoryId: rpg.id }).length, 0);
  } finally {
    db.close();
  }
});

test('BibliotecaDB manages Nexus sources (fuentes) and library preferences', () => {
  const db = new BibliotecaDB(':memory:');
  try {
    const src = db.addSource({ nombre: 'Official', url: 'https://example.com/nexus.json' });
    assert.equal(src.enabled, true);
    assert.equal(db.listSources().length, 1);
    assert.equal(db.deleteSource(src.id), true);
    assert.equal(db.listSources().length, 0);

    assert.equal(db.getPreference('sortBy', 'recent'), 'recent');
    db.setPreference('sortBy', 'title');
    assert.equal(db.getPreference('sortBy'), 'title');

    db.addGame({ titulo: 'IGDB Game', igdb_id: '1877' });
    assert.equal(db.getGameByIgdbId('1877')?.titulo, 'IGDB Game');
    assert.equal(db.getGameByIgdbId('999999'), null);
  } finally {
    db.close();
  }
});
