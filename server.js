const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const root = __dirname;
const db = new DatabaseSync(path.join(root, "aytei.db"));

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS scores (
    id TEXT PRIMARY KEY,
    player_id TEXT NOT NULL,
    username TEXT NOT NULL,
    score INTEGER NOT NULL,
    completion_time INTEGER NOT NULL,
    completed_words INTEGER NOT NULL,
    achieved_at TEXT NOT NULL,
    FOREIGN KEY(player_id) REFERENCES players(id)
  );
  CREATE INDEX IF NOT EXISTS scores_player ON scores(player_id);
  CREATE INDEX IF NOT EXISTS scores_ranking ON scores(score DESC, completion_time ASC);
`);

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp"
};

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let data = "";
    request.on("data", chunk => {
      data += chunk;
      if (data.length > 4096) {
        reject(new Error("Request too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try { resolve(JSON.parse(data || "{}")); }
      catch { reject(new Error("Invalid JSON")); }
    });
  });
}

function playerId(raw) {
  return typeof raw === "string" && /^[a-zA-Z0-9_-]{8,80}$/.test(raw) ? raw : null;
}

function username(raw) {
  return typeof raw === "string" ? raw.trim().slice(0, 24) : "";
}

function leaderboardRows(limit = 100) {
  return db.prepare(`
    SELECT p.id, p.name,
           b.score,
           b.completion_time,
           b.achieved_at,
           (SELECT COUNT(*) FROM scores s WHERE s.player_id = p.id) AS games_played,
           (SELECT ROUND(AVG(s.score)) FROM scores s WHERE s.player_id = p.id) AS average_score
    FROM players p
    JOIN scores b ON b.id = (
      SELECT s.id FROM scores s
      WHERE s.player_id = p.id
      ORDER BY s.score DESC, s.completion_time ASC, s.achieved_at ASC
      LIMIT 1
    )
    ORDER BY b.score DESC, b.completion_time ASC, b.achieved_at ASC
    LIMIT ?
  `).all(limit);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

  if (request.method === "POST" && url.pathname === "/api/scores") {
    try {
      const origin = request.headers.origin;
      if (origin && !origin.startsWith(`http://${request.headers.host}`) && !origin.startsWith(`https://${request.headers.host}`)) {
        return json(response, 403, { error: "Forbidden origin" });
      }

      const body = await readJson(request);
      const id = playerId(body.playerId);
      const name = username(body.username);
      const elapsed = Number(body.elapsedSeconds);
      const completedWords = Number(body.completedWords);
      const attemptId = typeof body.attemptId === "string" && /^[a-zA-Z0-9_-]{8,80}$/.test(body.attemptId) ? body.attemptId : null;

      if (!id || name.length < 2 || !attemptId) return json(response, 400, { error: "Invalid player information" });
      if (!Number.isInteger(elapsed) || elapsed < 1 || elapsed > 86400) return json(response, 400, { error: "Invalid completion time" });
      if (!Number.isInteger(completedWords) || completedWords < 10 || completedWords > 16) return json(response, 400, { error: "Puzzle is incomplete" });

      const baseScore = completedWords * 1000;
      const score = Math.max(0, baseScore - elapsed * 100);
      const achievedAt = new Date().toISOString();

      const existing = db.prepare("SELECT id FROM scores WHERE id = ?").get(attemptId);
      if (existing) return json(response, 200, { saved: false, duplicate: true });

      db.exec("BEGIN");
      db.prepare(`INSERT INTO players(id, name, created_at) VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET name = excluded.name`).run(id, name, achievedAt);
      db.prepare(`INSERT INTO scores(id, player_id, username, score, completion_time, completed_words, achieved_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(attemptId, id, name, score, elapsed, completedWords, achievedAt);
      db.exec("COMMIT");

      return json(response, 201, { saved: true, score, elapsedSeconds: elapsed, achievedAt });
    } catch (error) {
      try { db.exec("ROLLBACK"); } catch {}
      return json(response, 400, { error: error.message || "Unable to save score" });
    }
  }

  if (request.method === "GET" && url.pathname === "/api/leaderboard") {
    return json(response, 200, { leaderboard: leaderboardRows() });
  }

  if (request.method === "GET" && url.pathname === "/api/stats") {
    const id = playerId(url.searchParams.get("playerId"));
    if (!id) return json(response, 400, { error: "Invalid player ID" });

    const player = db.prepare("SELECT id, name FROM players WHERE id = ?").get(id);
    if (!player) return json(response, 404, { error: "Player not found" });

    const stats = db.prepare(`
      SELECT COUNT(*) AS gamesPlayed, MAX(score) AS highestScore,
             ROUND(AVG(score)) AS averageScore
      FROM scores WHERE player_id = ?
    `).get(id);

    const previousScores = db.prepare(`
      SELECT id, score, completion_time, completed_words, achieved_at
      FROM scores WHERE player_id = ?
      ORDER BY achieved_at DESC
    `).all(id);

    const ranked = leaderboardRows(1000);
    const rankIndex = ranked.findIndex(row => row.id === id);

    return json(response, 200, {
      player,
      highestScore: stats.highestScore,
      totalGamesPlayed: stats.gamesPlayed,
      averageScore: stats.averageScore,
      globalRank: rankIndex >= 0 ? rankIndex + 1 : null,
      previousScores
    });
  }

  let relative = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
  if (relative.includes("..")) return json(response, 400, { error: "Invalid path" });
  const file = path.join(root, relative);
  fs.readFile(file, (error, data) => {
    if (error) return json(response, 404, { error: "Not found" });
    response.writeHead(200, { "Content-Type": mime[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
    response.end(data);
  });
});

const port = Number(process.env.PORT || 4173);
server.listen(port, "127.0.0.1", () => console.log(`AYTEI server running at http://127.0.0.1:${port}`));
