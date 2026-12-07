const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

class BibliotecaDB {
  constructor(dbPath) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this._initSchema();
  }

  _initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS juegos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        titulo TEXT NOT NULL,
        igdb_id TEXT,
        steam_id TEXT,
        cover_url TEXT,
        install_path TEXT,
        ruta_ejecutable TEXT,
        instalado INTEGER NOT NULL DEFAULT 0,
        playtime_seconds INTEGER NOT NULL DEFAULT 0,
        last_played_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS sesiones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        juego_id INTEGER NOT NULL,
        started_at TEXT NOT NULL DEFAULT (datetime('now')),
        ended_at TEXT,
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (juego_id) REFERENCES juegos(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS fuentes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        url TEXT NOT NULL UNIQUE,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS preferencias_biblioteca (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS categorias_personalizadas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS juegos_categorias_personalizadas (
        juego_id INTEGER NOT NULL,
        categoria_id INTEGER NOT NULL,
        PRIMARY KEY (juego_id, categoria_id),
        FOREIGN KEY (juego_id) REFERENCES juegos(id) ON DELETE CASCADE,
        FOREIGN KEY (categoria_id) REFERENCES categorias_personalizadas(id) ON DELETE CASCADE
      );
    `);
  }

  close() {
    this.db.close();
  }

  listGames({ search = '', categoryId = null, installedOnly = false } = {}) {
    const conditions = [];
    const params = [];

    if (search && search.trim()) {
      conditions.push('LOWER(j.titulo) LIKE ?');
      params.push(`%${search.trim().toLowerCase()}%`);
    }
    if (installedOnly) {
      conditions.push('j.instalado = 1');
    }
    if (categoryId !== null && categoryId !== undefined && categoryId !== '') {
      conditions.push(
        'EXISTS (SELECT 1 FROM juegos_categorias_personalizadas jcp WHERE jcp.juego_id = j.id AND jcp.categoria_id = ?)'
      );
      params.push(Number(categoryId));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT j.* FROM juegos j ${whereClause} ORDER BY COALESCE(j.last_played_at, j.created_at) DESC, j.id DESC`
      )
      .all(...params);

    return rows.map((row) => this._hydrateGame(row));
  }

  _hydrateGame(row) {
    if (!row) return null;
    const categories = this.db
      .prepare(
        `SELECT c.id, c.nombre
         FROM categorias_personalizadas c
         INNER JOIN juegos_categorias_personalizadas jcp ON jcp.categoria_id = c.id
         WHERE jcp.juego_id = ?
         ORDER BY c.nombre ASC`
      )
      .all(row.id);

    return {
      ...row,
      instalado: Boolean(row.instalado),
      categories
    };
  }

  getGame(id) {
    const row = this.db.prepare('SELECT * FROM juegos WHERE id = ?').get(Number(id));
    return this._hydrateGame(row);
  }

  getGameByIgdbId(igdbId) {
    if (igdbId === null || igdbId === undefined || String(igdbId).trim() === '') return null;
    const row = this.db.prepare('SELECT * FROM juegos WHERE igdb_id = ?').get(String(igdbId).trim());
    return this._hydrateGame(row);
  }

  addGame({
    titulo,
    igdb_id = null,
    steam_id = null,
    cover_url = null,
    install_path = null,
    ruta_ejecutable = null,
    instalado = false
  }) {
    if (!titulo || typeof titulo !== 'string' || !titulo.trim()) {
      throw new Error('Game title is required');
    }

    const isInstalled = instalado || Boolean(ruta_ejecutable && ruta_ejecutable.trim()) ? 1 : 0;
    const result = this.db
      .prepare(
        `INSERT INTO juegos (titulo, igdb_id, steam_id, cover_url, install_path, ruta_ejecutable, instalado)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        titulo.trim(),
        igdb_id,
        steam_id,
        cover_url,
        install_path || null,
        ruta_ejecutable || null,
        isInstalled
      );

    return this.getGame(result.lastInsertRowid);
  }

  updateGame(id, patch = {}) {
    const existing = this.getGame(id);
    if (!existing) return null;

    const allowed = [
      'titulo',
      'igdb_id',
      'steam_id',
      'cover_url',
      'install_path',
      'ruta_ejecutable',
      'instalado'
    ];
    const updates = [];
    const values = [];

    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(patch, key)) {
        updates.push(`${key} = ?`);
        if (key === 'instalado') {
          values.push(patch[key] ? 1 : 0);
        } else {
          values.push(patch[key]);
        }
      }
    }

    if (updates.length > 0) {
      values.push(Number(id));
      this.db.prepare(`UPDATE juegos SET ${updates.join(', ')} WHERE id = ?`).run(...values);
    }

    return this.getGame(id);
  }

  deleteGame(id) {
    const result = this.db.prepare('DELETE FROM juegos WHERE id = ?').run(Number(id));
    return result.changes > 0;
  }

  startSession(juegoId) {
    const game = this.getGame(juegoId);
    if (!game) throw new Error(`Game not found: ${juegoId}`);

    const now = new Date().toISOString();
    const result = this.db
      .prepare('INSERT INTO sesiones (juego_id, started_at) VALUES (?, ?)')
      .run(Number(juegoId), now);

    this.db
      .prepare('UPDATE juegos SET last_played_at = ? WHERE id = ?')
      .run(now, Number(juegoId));

    return {
      sessionId: Number(result.lastInsertRowid),
      juegoId: Number(juegoId),
      startedAt: now
    };
  }

  endSession(sessionId, durationSecondsOverride = null) {
    const session = this.db.prepare('SELECT * FROM sesiones WHERE id = ?').get(Number(sessionId));
    if (!session) return null;
    if (session.ended_at) return session;

    const endedAt = new Date().toISOString();
    const computedDuration =
      typeof durationSecondsOverride === 'number' && durationSecondsOverride >= 0
        ? Math.floor(durationSecondsOverride)
        : Math.max(0, Math.floor((Date.parse(endedAt) - Date.parse(session.started_at)) / 1000));

    this.db
      .prepare('UPDATE sesiones SET ended_at = ?, duration_seconds = ? WHERE id = ?')
      .run(endedAt, computedDuration, Number(sessionId));

    this.db
      .prepare('UPDATE juegos SET playtime_seconds = playtime_seconds + ? WHERE id = ?')
      .run(computedDuration, session.juego_id);

    return {
      id: Number(sessionId),
      juego_id: session.juego_id,
      started_at: session.started_at,
      ended_at: endedAt,
      duration_seconds: computedDuration
    };
  }

  listCategories() {
    return this.db
      .prepare('SELECT id, nombre, created_at FROM categorias_personalizadas ORDER BY nombre ASC')
      .all();
  }

  createCategory(nombre) {
    if (!nombre || typeof nombre !== 'string' || !nombre.trim()) {
      throw new Error('Category name is required');
    }
    const result = this.db
      .prepare('INSERT INTO categorias_personalizadas (nombre) VALUES (?)')
      .run(nombre.trim());
    return this.db
      .prepare('SELECT id, nombre, created_at FROM categorias_personalizadas WHERE id = ?')
      .get(result.lastInsertRowid);
  }

  deleteCategory(id) {
    const result = this.db
      .prepare('DELETE FROM categorias_personalizadas WHERE id = ?')
      .run(Number(id));
    return result.changes > 0;
  }

  assignGameCategory(juegoId, categoriaId) {
    this.db
      .prepare(
        'INSERT OR IGNORE INTO juegos_categorias_personalizadas (juego_id, categoria_id) VALUES (?, ?)'
      )
      .run(Number(juegoId), Number(categoriaId));
    return this.getGame(juegoId);
  }

  removeGameCategory(juegoId, categoriaId) {
    this.db
      .prepare('DELETE FROM juegos_categorias_personalizadas WHERE juego_id = ? AND categoria_id = ?')
      .run(Number(juegoId), Number(categoriaId));
    return this.getGame(juegoId);
  }

  listSources() {
    return this.db
      .prepare('SELECT id, nombre, url, enabled, created_at FROM fuentes ORDER BY id DESC')
      .all()
      .map((s) => ({ ...s, enabled: Boolean(s.enabled) }));
  }

  addSource({ nombre, url }) {
    if (!nombre || !url) throw new Error('Source name and URL are required');
    const result = this.db
      .prepare('INSERT INTO fuentes (nombre, url) VALUES (?, ?)')
      .run(nombre.trim(), url.trim());
    const row = this.db
      .prepare('SELECT id, nombre, url, enabled, created_at FROM fuentes WHERE id = ?')
      .get(result.lastInsertRowid);
    return { ...row, enabled: Boolean(row.enabled) };
  }

  deleteSource(id) {
    const result = this.db.prepare('DELETE FROM fuentes WHERE id = ?').run(Number(id));
    return result.changes > 0;
  }

  getPreference(key, defaultValue = null) {
    const row = this.db
      .prepare('SELECT value FROM preferencias_biblioteca WHERE key = ?')
      .get(String(key));
    if (!row) return defaultValue;
    try {
      return JSON.parse(row.value);
    } catch {
      return row.value;
    }
  }

  setPreference(key, value) {
    const serialized = JSON.stringify(value);
    this.db
      .prepare(
        `INSERT INTO preferencias_biblioteca (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(String(key), serialized);
    return value;
  }

  getStats() {
    const totals = this.db
      .prepare(
        `SELECT
          COUNT(*) AS totalGames,
          SUM(CASE WHEN instalado = 1 THEN 1 ELSE 0 END) AS installedGames,
          COALESCE(SUM(playtime_seconds), 0) AS totalPlaytimeSeconds
        FROM juegos`
      )
      .get();

    const recentGames = this.listGames().slice(0, 6);
    return {
      totalGames: Number(totals.totalGames || 0),
      installedGames: Number(totals.installedGames || 0),
      totalPlaytimeSeconds: Number(totals.totalPlaytimeSeconds || 0),
      recentGames
    };
  }
}

module.exports = {
  BibliotecaDB
};
