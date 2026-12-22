const puzzleProfiles = {
  aytei: {
    title: "AYTEI Tech Empowerment",
    theme: "African Youth in Tech",
    words: ["TECHNOLOGY", "DIGITAL", "SKILLS", "INNOVATION", "ENTREPRENEURSHIP", "EMPOWER", "LEARN", "INNOVATE", "AFRICA", "YOUTH", "CYBERSECURITY", "ROBOTICS", "FORENSICS", "SCHOLARSHIPS", "SUMMIT", "NONPROFIT"]
  },
  cybersecurity: {
    title: "Cybersecurity Academy",
    theme: "Digital Safety",
    words: ["CYBERSECURITY", "PHISHING", "MALWARE", "FIREWALL", "PASSWORD", "ENCRYPTION", "HACKING", "PRIVACY", "ANTIVIRUS", "FORENSICS", "NETWORK", "DIGITAL"]
  },
  innovation: {
    title: "Pan-African Innovation",
    theme: "Technology",
    words: ["AFRICA", "INNOVATION", "TECHNOLOGY", "YOUTH", "ENTREPRENEURSHIP", "UNITY", "CULTURE", "DIGITAL", "COMMUNITY", "FUTURE"]
  }
};

let activePuzzle = puzzleProfiles.aytei;
let words = activePuzzle.words;
let size = 18;
let grid = [];
let started = false;
let seconds = 0;
let timerId = null;
let selecting = false;
let selected = [];

const gridElement = document.getElementById("letterGrid");
const wordPanel = document.getElementById("wordPanel");
const timerElement = document.getElementById("timer");
const foundCountElement = document.getElementById("foundCount");
const modal = document.getElementById("modal");

function formatDate() {
  const date = new Date();
  document.getElementById("dateLabel").textContent = date.toLocaleDateString("en-GB", {
    weekday: "short", day: "2-digit", month: "short"
  }).replace(/,/g, ",").toUpperally;
}

function safeFormatDate() {
  const date = new Date();
  document.getElementById("dateLabel").textContent = date.toLocaleDateString("en-GB", {
    weekday: "short", day: "2-digit", month: "short"
  }).toUpperCase();
}

function createGrid() {
  const randomLetters = "KZJDIBFTVLUNXMRHOCSYGAEPQW";
  grid = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => randomLetters[Math.floor(Math.random() * randomLetters.length)])
  );

  const directions = [[0, 1], [1, 0], [1, 1], [1, -1], [0, -1], [-1, 0], [-1, -1], [-1, 1]];
  const occupied = new Set();

  [...words].sort((a, b) => b.length - a.length).forEach(word => {
    const candidates = [];

    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        directions.forEach(([dr, dc]) => {
          const endRow = row + dr * (word.length - 1);
          const endCol = col + dc * (word.length - 1);
          if (endRow < 0 || endRow >= size || endCol < 0 || endCol >= size) return;

          let canPlace = true;
          for (let i = 0; i < word.length; i++) {
            if (occupied.has(`${row + dr * i}-${col + dc * i}`)) {
              canPlace = false;
              break;
            }
          }
          if (canPlace) candidates.push([row, col, dr, dc]);
        });
      }
    }

    if (!candidates.length) return;
    const [row, col, dr, dc] = candidates[Math.floor(Math.random() * candidates.length)];
    for (let i = 0; i < word.length; i++) {
      const r = row + dr * i;
      const c = col + dc * i;
      grid[r][c] = word[i];
      occupied.add(`${r}-${c}`);
    }
  });
}

function renderGrid() {
  gridElement.innerHTML = "";
  gridElement.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
  grid.forEach((row, r) => row.forEach((letter, c) => {
    const button = document.createElement("button");
    button.className = "letter";
    button.textContent = letter;
    button.dataset.row = r;
    button.dataset.col = c;
    gridElement.appendChild(button);
  }));

  wordPanel.innerHTML = "";
  words.forEach(word => {
    const item = document.createElement("div");
    item.className = "word";
    item.textContent = word;
    item.dataset.word = word;
    wordPanel.appendChild(item);
  });
}

function beginTimer() {
  if (started) return;
  started = true;
  timerId = window.setInterval(() => {
    seconds += 1;
    timerElement.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }, 1000);
}

function getCellFromPoint(clientX, clientY) {
  const element = document.elementFromPoint(clientX, clientY);
  return element && element.classList.contains("letter") ? element : null;
}

function updateSelection(start, end) {
  gridElement.querySelectorAll(".letter.selected").forEach(cell => cell.classList.remove("selected"));
  selected = [];

  const sr = Number(start.dataset.row);
  const sc = Number(start.dataset.col);
  const er = Number(end.dataset.row);
  const ec = Number(end.dataset.col);
  let dr = Math.sign(er - sr);
  let dc = Math.sign(ec - sc);

  if (sr !== er && sc !== ec && Math.abs(er - sr) !== Math.abs(ec - sc)) {
    dc = 0;
  }

  const length = Math.max(Math.abs(er - sr), Math.abs(ec - sc)) + 1;
  for (let i = 0; i < length; i++) {
    const r = sr + dr * i;
    const c = sc + dc * i;
    if (r < 0 || r >= size || c < 0 || c >= size) break;
    const cell = gridElement.querySelector(`[data-row="${r}"][data-col="${c}"]`);
    if (cell) {
      cell.classList.add("selected");
      selected.push(cell);
    }
  }
}

function finishSelection() {
  if (!selecting) return;
  selecting = false;
  const forward = selected.map(cell => cell.textContent).join("");
  const reverse = [...selected].reverse().map(cell => cell.textContent).join("");
  const match = words.find(word => word === forward || word === reverse);

  if (match) {
    selected.forEach(cell => {
      cell.classList.remove("selected");
      cell.classList.add("found");
    });
    const wordElement = wordPanel.querySelector(`[data-word="${match}"]`);
    if (wordElement && !wordElement.classList.contains("found-word")) {
      wordElement.classList.add("found-word");
      const count = wordPanel.querySelectorAll(".found-word").length;
      foundCountElement.textContent = `${count}/${words.length}`;
      if (count === words.length) completePuzzle();
    }
  } else {
    selected.forEach(cell => cell.classList.remove("selected"));
  }
  selected = [];
}

let playerId = localStorage.getItem("aytei-player-id");
if (!playerId) {
  playerId = crypto.randomUUID().replace(/-/g, "");
  localStorage.setItem("aytei-player-id", playerId);
}

async function saveScore(elapsedSeconds = seconds) {
  const attemptId = crypto.randomUUID().replace(/-/g, "");
  const response = await fetch("/api/scores", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      playerId,
      username: playerName,
      elapsedSeconds: Math.max(1, elapsedSeconds),
      completedWords: words.length,
      attemptId
    })
  });
  if (!response.ok) throw new Error((await response.json()).error || "Unable to save score");
  return response.json();
}

function startPuzzle(profileKey) {
  activePuzzle = puzzleProfiles[profileKey] || puzzleProfiles.aytei;
  words = activePuzzle.words;
  size = profileKey === "custom" || profileKey === "innovation" ? 18 : words.length === 16 ? 18 : 16;
  started = false;
  seconds = 0;
  selected = [];
  window.clearInterval(timerId);
  timerElement.textContent = "0:00";
  foundCountElement.textContent = `0/${words.length}`;
  document.querySelector(".hero h1").textContent = activePuzzle.title;
  updatePuzzleIntro();
  createGrid();
  renderGrid();
  document.getElementById("dailyView").hidden = false;
  document.getElementById("sideView").hidden = true;
}

function updatePuzzleIntro() {
  const intro = document.querySelector(".intro");
  intro.innerHTML = `Theme: ${activePuzzle.theme}. Find all ${words.length} words as fast as you can — everyone plays the same puzzle today.<br class="desktop-break"> <span id="playedCount">0 people</span> have played today.`;
  if (playerName) {
    const welcome = document.createElement("strong");
    welcome.style.display = "block";
    welcome.style.marginTop = "8px";
    welcome.textContent = `Welcome, ${playerName}.`;
    intro.append(welcome);
  }
}

function completePuzzle() {
  const finalSeconds = Math.max(1, seconds);
  const finalTime = formatSeconds(finalSeconds);
  timerElement.textContent = finalTime;
  window.clearInterval(timerId);

  const modalContent = document.getElementById("modalContent");
  modalContent.innerHTML = `
    <h2>Puzzle complete, ${escapeHtml(playerName)}!</h2>
    <p>${escapeHtml(playerName)}, you found all ${words.length} words in ${finalTime}. Nicely done.</p>
    <div class="leaderboard-row"><span>${escapeHtml(playerName)}'s score</span><strong>Saving score...</strong></div>
    <div class="leaderboard-row"><span>${escapeHtml(playerName)}'s time</span><strong>${finalTime}</strong></div>
  `;
  modal.showModal();

  saveScore(finalSeconds).then(result => {
    const scoreRow = modalContent.querySelector(".leaderboard-row strong");
    if (scoreRow) scoreRow.textContent = result.score.toLocaleString();
  }).catch(error => {
    const scoreRow = modalContent.querySelector(".leaderboard-row strong");
    if (scoreRow) scoreRow.textContent = "Not saved";
  });
}

gridElement.addEventListener("pointerdown", event => {
  const cell = event.target.closest(".letter");
  if (!cell) return;
  event.preventDefault();
  beginTimer();
  selecting = true;
  gridElement.setPointerCapture?.(event.pointerId);
  updateSelection(cell, cell);
});

gridElement.addEventListener("pointermove", event => {
  if (!selecting) return;
  const start = selected[0];
  const end = getCellFromPoint(event.clientX, event.clientY);
  if (start && end) updateSelection(start, end);
});

window.addEventListener("pointerup", finishSelection);

function openModal(title, rows) {
  document.getElementById("modalContent").innerHTML = `<h2>${title}</h2>` + rows.map(row => `<div class="leaderboard-row"><span>${row[0]}</span><strong>${row[1]}</strong></div>`).join("");
  modal.showModal();
}

document.getElementById("modalClose").addEventListener("click", () => modal.close());
document.getElementById("leaderboardButton").addEventListener("click", async () => {
  const response = await fetch("/api/leaderboard");
  const data = await response.json();
  const rows = (data.leaderboard || []).slice(0, 20).map((row, index) => [
    `${index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : index + 1}. ${row.name}`,
    `${row.score.toLocaleString()} · ${formatSeconds(row.completion_time)}`
  ]);
  openModal("Global leaderboard", rows.length ? rows : [["No completed games yet", ""]]);
});

document.querySelectorAll(".nav-link").forEach(button => {
  button.addEventListener("click", () => {
    const view = button.dataset.view;
    document.querySelectorAll(".nav-link").forEach(link => link.classList.remove("active"));
    button.classList.add("active");
    if (view === "daily") {
      document.getElementById("dailyView").hidden = false;
      document.getElementById("sideView").hidden = true;
    } else {
      document.getElementById("dailyView").hidden = true;
      document.getElementById("sideView").hidden = false;
      showSideView(view);
    }
  });
});

function showSideView(view) {
  const sideContent = document.getElementById("sideContent");
  const labels = { challenges: "Challenges", challenge: "Challenge", make: "Make a puzzle", signin: "Sign in" };
  if (view === "signin") {
    sideContent.innerHTML = `<h1>Sign in</h1>
      <p>Use only your player name. No password or account details are required.</p>
      <form class="maker-form" id="signinForm">
        <label>Username<input id="signinUsername" type="text" minlength="2" maxlength="24" required autocomplete="nickname" value="${escapeHtml(playerName)}"></label>
        <button type="submit">Continue</button>
      </form>`;
    document.getElementById("signinForm").addEventListener("submit", event => {
      event.preventDefault();
      playerName = document.getElementById("signinUsername").value.trim();
      if (playerName.length < 2) return;
      localStorage.setItem("aytei-player-name", playerName);
      const intro = document.querySelector(".intro");
      intro.querySelectorAll("strong").forEach(element => element.remove());
      const welcome = document.createElement("strong");
      welcome.style.display = "block";
      welcome.style.marginTop = "8px";
      intro.append(welcome);
      welcome.textContent = `Welcome, ${playerName}.`;
      openModal("Signed in", [["Username", escapeHtml(playerName)], ["Player ID", playerId.slice(0, 12) + "..."]]);
    });
  } else if (view === "make") {
    sideContent.innerHTML = `<h1>Make a puzzle</h1>
      <form class="maker-form" id="makerForm">
        <label>Puzzle title<input id="puzzleTitleInput" type="text" maxlength="50" required placeholder="My AYTEI Challenge"></label>
        <label>Theme<input id="puzzleThemeInput" type="text" maxlength="40" required placeholder="Digital Futures"></label>
        <label>Words<textarea id="puzzleWordsInput" rows="5" required placeholder="ENTER ONE WORD PER LINE&#10;INNOVATION&#10;TECHNOLOGY&#10;AFRICA"></textarea></label>
        <p class="maker-note">Add 10-16 letters-only words, one word per line.</p>
        <button type="submit">Create and play</button>
      </form>`;
    document.getElementById("makerForm").addEventListener("submit", event => {
      event.preventDefault();
      const title = document.getElementById("puzzleTitleInput").value.trim();
      const theme = document.getElementById("puzzleThemeInput").value.trim();
      const words = [...new Set(document.getElementById("puzzleWordsInput").value
        .toUpperCase()
        .replace(/[,;]+/g, "\n")
        .split(/\s+/)
        .map(word => word.replace(/[^A-Z]/g, ""))
        .filter(word => word.length >= 3 && word.length <= 17))];

      if (words.length < 10 || words.length > 16) {
        openModal("Puzzle needs more words", [["Valid words found", `${words.length}/10-16`]]);
        return;
      }

      puzzleProfiles.custom = { title, theme, words };
      startPuzzle("custom");
      document.querySelectorAll(".nav-link").forEach(link => link.classList.remove("active"));
    });
  } else if (view === "leaderboard") {
    loadLeaderboardPage(sideContent);
  } else if (view === "challenges") {
    sideContent.innerHTML = `<h1>Challenges</h1><div class="side-grid">
      <button class="puzzle-card puzzle-card-button" data-profile="aytei"><h3>AYTEI Tech Empowerment</h3><p>Digital Skills · 16 words</p></button>
      <button class="puzzle-card puzzle-card-button" data-profile="cybersecurity"><h3>Cybersecurity Academy</h3><p>Digital Safety · 12 words</p></button>
      <button class="puzzle-card puzzle-card-button" data-profile="innovation"><h3>Pan-African Innovation</h3><p>Technology · 10 words</p></button>
    </div>`;
    sideContent.querySelectorAll("[data-profile]").forEach(card => {
      card.addEventListener("click", () => startPuzzle(card.dataset.profile));
    });
  }
}

function formatSeconds(total) {
  const minutes = Math.floor(total / 60);
  const remaining = total % 60;
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

async function loadLeaderboardPage(container) {
  container.innerHTML = `<h1>Global leaderboard</h1><p>Loading scores...</p>`;

  let board = { leaderboard: [] };
  let stats = null;

  try {
    const timeout = new Promise((_, reject) => window.setTimeout(() => reject(new Error("Leaderboard request timed out")), 8000));
    const [boardResponse, statsResponse] = await Promise.race([
      Promise.all([
        fetch("/api/leaderboard", { cache: "no-store" }),
        fetch(`/api/stats?playerId=${encodeURIComponent(playerId)}`, { cache: "no-store" })
      ]),
      timeout
    ]);

    if (!boardResponse.ok) throw new Error("Unable to load the leaderboard");
    board = await boardResponse.json();
    stats = statsResponse.ok ? await statsResponse.json() : null;
  } catch (error) {
    container.innerHTML = `<h1>Global leaderboard</h1><div class="puzzle-card"><h3>Scores could not be loaded</h3><p>${escapeHtml(error.message)}</p><button class="action-button" id="retryLeaderboard">Retry</button></div>`;
    document.getElementById("retryLeaderboard")?.addEventListener("click", () => loadLeaderboardPage(container));
    return;
  }

  const rows = (board.leaderboard || []).map((row, index) => {
    const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : index + 1;
    const date = new Date(row.achieved_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    return `<tr><td><span class="rank-medal">${medal}</span></td><td>${escapeHtml(row.name)}</td><td>${row.score.toLocaleString()}</td><td>${formatSeconds(row.completion_time)}</td><td>${date}</td></tr>`;
  }).join("");

  const personal = stats ? `<div class="player-stats">
    <div><strong>${stats.highestScore?.toLocaleString() || 0}</strong><span>Highest score</span></div>
    <div><strong>${stats.totalGamesPlayed}</strong><span>Total games</span></div>
    <div><strong>${stats.averageScore?.toLocaleString() || 0}</strong><span>Average score</span></div>
    <div><strong>${stats.globalRank || "—"}</strong><span>Global rank</span></div>
  </div>` : "";

  const history = stats?.previousScores?.length ? `<h2>Previous scores</h2><table class="leaderboard-table"><thead><tr><th>Score</th><th>Time</th><th>Date</th></tr></thead><tbody>${stats.previousScores.map(score => `<tr><td>${score.score.toLocaleString()}</td><td>${formatSeconds(score.completion_time)}</td><td>${new Date(score.achieved_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</td></tr>`).join("")}</tbody></table>` : "";

  container.innerHTML = `<h1>Global leaderboard</h1>${personal}<table class="leaderboard-table"><thead><tr><th>Rank</th><th>Player</th><th>Highest score</th><th>Completion time</th><th>Date achieved</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No completed games yet</td></tr>'}</tbody></table>${history}`;
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

document.getElementById("backButton").addEventListener("click", () => {
  document.getElementById("dailyView").hidden = false;
  document.getElementById("sideView").hidden = true;
  document.querySelectorAll(".nav-link").forEach(link => link.classList.remove("active"));
  document.querySelector('[data-view="daily"]').classList.add("active");
});

document.getElementById("brandButton").addEventListener("click", () => document.getElementById("backButton").click());
document.getElementById("challengesButton").addEventListener("click", () => document.querySelector('[data-view="challenges"]').click());

const usernameModal = document.getElementById("usernameModal");
const usernameForm = document.getElementById("usernameForm");
const usernameInput = document.getElementById("usernameInput");
let playerName = localStorage.getItem("aytei-player-name") || "";
usernameInput.value = playerName;

usernameForm.addEventListener("submit", event => {
  event.preventDefault();
  playerName = usernameInput.value.trim();
  if (!playerName) return;

  localStorage.setItem("aytei-player-name", playerName);
  const intro = document.querySelector(".intro");
  intro.querySelectorAll("strong").forEach(element => element.remove());
  const welcome = document.createElement("strong");
  welcome.style.display = "block";
  welcome.style.marginTop = "8px";
  welcome.textContent = `Welcome, ${playerName}.`;
  intro.append(welcome);
  usernameModal.close();
});

safeFormatDate();
createGrid();
renderGrid();
usernameModal.showModal();
requestAnimationFrame(() => usernameInput.focus());
