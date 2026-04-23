// Main app — screen management, UI logic, wiring everything together

const APP = {
  screen: 'landing',  // landing | lobby | selecting | intro | racing | winner
  room: null,
  raceRenderer: null,
  raceResult: null,
  myCharacterId: null,
  music: null,
};

// ============================================
// SCREEN MANAGEMENT
// ============================================

function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  const screen = document.getElementById(screenId);
  if (screen) {
    screen.classList.add('active');
    APP.screen = screenId;
  }
}

// ============================================
// LANDING SCREEN
// ============================================

function handleCreate() {
  startMusic();
  createRoom().then((code) => {
    document.getElementById('room-code-display').textContent = code;
    document.getElementById('room-code-share').textContent = code;
    history.replaceState(null, '', '?room=' + code);
    showScreen('lobby-screen');
    setupDisconnect();
  }).catch((err) => {
    alert('Error creating room: ' + err.message);
  });
}

function handleJoin() {
  startMusic();
  const code = document.getElementById('join-code-input').value;
  if (!code || code.length < 4) {
    shakeElement(document.getElementById('join-code-input'));
    return;
  }
  joinRoom(code).then((code) => {
    history.replaceState(null, '', '?room=' + code);
    showScreen('select-screen');
    setupDisconnect();
  }).catch((err) => {
    alert(err.message);
  });
}

// ============================================
// LOBBY SCREEN (host waits, shows code)
// ============================================

function handleHostProceed() {
  showScreen('select-screen');
}

// ============================================
// CHARACTER SELECT SCREEN
// ============================================

function buildCharacterGrid() {
  const grid = document.getElementById('character-grid');
  grid.innerHTML = '';

  CHARACTERS.forEach((char) => {
    const card = document.createElement('div');
    card.className = 'char-card';
    card.id = 'char-card-' + char.id;
    card.style.setProperty('--char-color', char.color);
    card.style.setProperty('--char-bg', char.bgColor);

    card.innerHTML = `
      <div class="char-preview" id="char-preview-${char.id}">
        <canvas class="char-canvas" id="char-canvas-${char.id}" width="160" height="200"></canvas>
      </div>
      <div class="char-name">${char.name}</div>
      <div class="char-subtitle">${char.subtitle}</div>
      <div class="char-taken-info" id="char-taken-${char.id}"></div>
    `;

    card.addEventListener('click', () => selectCharacterCard(char.id));
    grid.appendChild(card);
  });

  // Render character previews
  if (SPRITE.loaded) {
    renderCharacterPreviews();
  }
}

function renderCharacterPreviews() {
  CHARACTERS.forEach((char) => {
    const canvas = document.getElementById('char-canvas-' + char.id);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    // Scale to fit the frame inside the canvas
    const previewScale = Math.min(cw / SPRITE.frameWidth, ch / SPRITE.frameHeight) * 0.9;
    const fw = SPRITE.frameWidth * previewScale;
    const fh = SPRITE.frameHeight * previewScale;
    const x = (cw - fw) / 2;
    const y = (ch - fh) / 2;

    drawCharacterFrame(ctx, char.id, 0, x, y, previewScale);
  });
}

function selectCharacterCard(charId) {
  // Check if already taken
  const card = document.getElementById('char-card-' + charId);
  if (card.classList.contains('taken')) return;

  // If already locked in, don't allow changing
  const myCard = APP.myCharacterId ? document.getElementById('char-card-' + APP.myCharacterId) : null;
  if (myCard && myCard.classList.contains('mine')) return;

  // Show the selection modal
  APP.myCharacterId = charId;
  showSelectionModal(charId);
}

function showSelectionModal(charId) {
  const char = CHARACTERS.find((c) => c.id === charId);
  const modal = document.getElementById('select-modal');
  const modalName = document.getElementById('modal-char-name');

  modalName.textContent = char.name;
  modal.classList.add('active');

  // Focus the name input
  setTimeout(() => document.getElementById('player-name-input').focus(), 100);
}

function confirmSelection() {
  const name = document.getElementById('player-name-input').value.trim();
  const book = document.getElementById('book-title-input').value.trim();

  if (!name) {
    shakeElement(document.getElementById('player-name-input'));
    return;
  }
  if (!book) {
    shakeElement(document.getElementById('book-title-input'));
    return;
  }

  selectCharacter(APP.myCharacterId, name, book).then(() => {
    const modal = document.getElementById('select-modal');
    modal.classList.remove('active');

    const card = document.getElementById('char-card-' + APP.myCharacterId);
    if (card) card.classList.add('mine');

    // Clear inputs
    document.getElementById('player-name-input').value = '';
    document.getElementById('book-title-input').value = '';
  }).catch((err) => {
    alert(err.message);
  });
}

function cancelSelection() {
  APP.myCharacterId = null;
  const modal = document.getElementById('select-modal');
  modal.classList.remove('active');
}

function updateCharacterGrid(room) {
  const taken = getTakenCharacters(room);
  const playerCount = getPlayerCount(room);

  CHARACTERS.forEach((char) => {
    const card = document.getElementById('char-card-' + char.id);
    const takenInfo = document.getElementById('char-taken-' + char.id);
    if (!card || !takenInfo) return;

    if (taken[char.id]) {
      card.classList.add('taken');
      takenInfo.innerHTML = `
        <div class="taken-name">${taken[char.id].playerName}</div>
        <div class="taken-book">${taken[char.id].bookTitle}</div>
      `;

      // Check if this is mine
      if (taken[char.id].playerId === currentPlayerId) {
        card.classList.add('mine');
        APP.myCharacterId = char.id;
      }
    } else {
      card.classList.remove('taken');
      card.classList.remove('mine');
      takenInfo.innerHTML = '';
    }
  });

  // Update player count
  const countEl = document.getElementById('player-count');
  if (countEl) countEl.textContent = `${playerCount}/8 RACERS`;

  // Show start button for host when we have at least 2 players
  const startBtn = document.getElementById('start-race-btn');
  if (startBtn) {
    if (isHost(room) && playerCount >= 2) {
      startBtn.style.display = 'block';
    } else {
      startBtn.style.display = 'none';
    }
  }

  // Show waiting message for non-hosts
  const waitMsg = document.getElementById('waiting-msg');
  if (waitMsg) {
    if (!isHost(room) && playerCount >= 2) {
      waitMsg.style.display = 'block';
    } else {
      waitMsg.style.display = 'none';
    }
  }
}

// ============================================
// HYPE INTRO
// ============================================

function playIntro(room) {
  showScreen('intro-screen');
  const container = document.getElementById('intro-container');

  // Phase 1: "BOOK" slams in
  setTimeout(() => {
    const book = document.createElement('div');
    book.className = 'intro-text slam-left';
    book.textContent = 'BOOK';
    container.appendChild(book);
    playScreenShake();
  }, 500);

  // Phase 2: "RACE" slams in
  setTimeout(() => {
    const race = document.createElement('div');
    race.className = 'intro-text slam-right';
    race.textContent = 'RACE';
    container.appendChild(race);
    playScreenShake();
  }, 1500);

  // Phase 3: Glass crack overlay
  setTimeout(() => {
    document.getElementById('crack-overlay').classList.add('active');
    playScreenShake();
  }, 2500);

  // Phase 4: Flash + character roster
  setTimeout(() => {
    container.innerHTML = '';
    document.getElementById('crack-overlay').classList.remove('active');
    flashScreen();
    showRoster(room);
  }, 3500);

  // Phase 5: "LET'S GO" flash then transition to race
  setTimeout(() => {
    const go = document.createElement('div');
    go.className = 'intro-text final-flash';
    go.textContent = "LET'S GO";
    container.appendChild(go);
    playScreenShake();
  }, 5000);
}

function showRoster(room) {
  const container = document.getElementById('intro-container');
  const roster = document.createElement('div');
  roster.className = 'intro-roster';

  const taken = getTakenCharacters(room);
  CHARACTERS.forEach((char) => {
    if (taken[char.id]) {
      const entry = document.createElement('div');
      entry.className = 'roster-entry';
      entry.innerHTML = `
        <span class="roster-name" style="color:${char.color}">${taken[char.id].playerName}</span>
        <span class="roster-as">as</span>
        <span class="roster-char">${char.name}</span>
      `;
      roster.appendChild(entry);
    }
  });

  container.appendChild(roster);
}

function playScreenShake() {
  document.body.classList.add('shake');
  setTimeout(() => document.body.classList.remove('shake'), 200);
}

function flashScreen() {
  const flash = document.getElementById('flash-overlay');
  flash.classList.add('active');
  setTimeout(() => flash.classList.remove('active'), 150);
}

// ============================================
// RACE SCREEN
// ============================================

function startRaceAnimation(room) {
  showScreen('race-screen');

  const canvas = document.getElementById('race-canvas');
  APP.raceRenderer = new RaceRenderer(canvas);

  // Build runners list from room data
  const taken = getTakenCharacters(room);
  const runners = [];
  CHARACTERS.forEach((char) => {
    if (taken[char.id]) {
      runners.push({
        characterId: char.id,
        playerName: taken[char.id].playerName,
        bookTitle: taken[char.id].bookTitle,
        playerId: taken[char.id].playerId,
        color: char.color,
      });
    }
  });

  // Simulate the race
  APP.raceResult = simulateRace(room.seed, runners);
  APP.raceRenderer.setRaceResult(APP.raceResult);

  // Render frame 0 so runners are visible at the start line
  APP.raceRenderer.render();

  // Countdown then start
  runCountdown(() => {
    APP.raceRenderer.start();
    APP.raceRenderer.onFinish = () => {
      setTimeout(() => showResults(), 1000);
    };
  });
}

function startMusic() {
  if (!APP.music) {
    APP.music = new Audio('assets/race-music.mp3');
    APP.music.loop = true;
    APP.music.volume = 0.4;
  }
  APP.music.currentTime = 0;
  APP.music.play().catch(() => {}); // ignore autoplay block
}

function stopMusic() {
  if (APP.music) {
    APP.music.pause();
    APP.music.currentTime = 0;
  }
}

function runCountdown(onComplete) {
  const overlay = document.getElementById('countdown-overlay');
  const steps = ['3', '2', '1', 'GO!'];
  let i = 0;

  overlay.style.display = 'flex';

  function showNext() {
    if (i >= steps.length) {
      overlay.style.display = 'none';
      overlay.textContent = '';
      onComplete();
      return;
    }

    overlay.textContent = steps[i];
    overlay.className = 'countdown-overlay countdown-pop';
    if (steps[i] === 'GO!') overlay.classList.add('countdown-go');
    playScreenShake();

    // Force reflow so animation replays
    void overlay.offsetWidth;

    i++;
    setTimeout(showNext, steps[i] ? 900 : 600);
  }

  setTimeout(showNext, 500);
}

// ============================================
// WINNER SCREEN
// ============================================

function showResults() {
  showScreen('winner-screen');

  const standings = getFinalStandings(APP.raceResult);
  const winner = standings[0];
  const winnerChar = CHARACTERS.find((c) => c.id === winner.characterId);
  const podium = standings.slice(0, 3);
  const rest = standings.slice(3);

  const container = document.getElementById('winner-content');
  container.innerHTML = '';

  // Header: book announcement
  const header = document.createElement('div');
  header.className = 'results-header';
  header.innerHTML = `
    <h2 class="winner-label">THE NEXT BOOK IS</h2>
    <div class="winner-book-title">${winner.bookTitle}</div>
  `;
  container.appendChild(header);

  // Podium (order: 2nd, 1st, 3rd for visual layout)
  const podiumEl = document.createElement('div');
  podiumEl.className = 'results-podium';

  const podiumOrder = podium.length >= 3
    ? [podium[1], podium[0], podium[2]]
    : podium.length === 2
      ? [podium[1], podium[0]]
      : [podium[0]];

  const heights = { 1: 100, 2: 70, 3: 50 };
  const placeLabels = { 1: '1ST', 2: '2ND', 3: '3RD' };

  podiumOrder.forEach((runner) => {
    const char = CHARACTERS.find((c) => c.id === runner.characterId);
    const spot = document.createElement('div');
    spot.className = 'podium-spot';

    // Sprite canvas
    const canvas = document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 140;
    canvas.className = 'podium-canvas';
    spot.appendChild(canvas);

    // Render sprite after append
    setTimeout(() => {
      const ctx = canvas.getContext('2d');
      const s = Math.min(canvas.width / SPRITE.frameWidth, canvas.height / SPRITE.frameHeight) * 0.85;
      const fw = SPRITE.frameWidth * s;
      const fh = SPRITE.frameHeight * s;
      drawCharacterFrame(ctx, runner.characterId, 0, (canvas.width - fw) / 2, (canvas.height - fh) / 2, s);
    }, 0);

    // Info
    const info = document.createElement('div');
    info.className = 'podium-info';
    info.innerHTML = `
      <div class="podium-player" style="color:${char.color}">${runner.playerName}</div>
      <div class="podium-time">${formatTime(runner.finishTime)}</div>
    `;
    spot.appendChild(info);

    // Pedestal
    const pedestal = document.createElement('div');
    pedestal.className = 'podium-pedestal';
    pedestal.style.height = heights[runner.place] + 'px';
    pedestal.style.background = char.color;
    pedestal.innerHTML = `<span class="podium-place">${placeLabels[runner.place]}</span>`;
    spot.appendChild(pedestal);

    podiumEl.appendChild(spot);
  });

  container.appendChild(podiumEl);

  // Rest of the runners
  if (rest.length > 0) {
    const listEl = document.createElement('div');
    listEl.className = 'results-rest';

    rest.forEach((runner) => {
      const char = CHARACTERS.find((c) => c.id === runner.characterId);
      const row = document.createElement('div');
      row.className = 'results-row';
      row.innerHTML = `
        <span class="results-place">${runner.place}.</span>
        <span class="results-name" style="color:${char.color}">${runner.playerName}</span>
        <span class="results-book">${runner.bookTitle}</span>
        <span class="results-time">${formatTime(runner.finishTime)}</span>
      `;
      listEl.appendChild(row);
    });

    container.appendChild(listEl);
  }

  // Race Again button (host only)
  if (APP.room && isHost(APP.room)) {
    const againBtn = document.createElement('button');
    againBtn.className = 'btn btn-primary race-again-btn';
    againBtn.textContent = 'RACE AGAIN';
    againBtn.addEventListener('click', handleRaceAgain);
    container.appendChild(againBtn);
  }

  // Confetti
  launchConfetti();
}

function handleRaceAgain() {
  if (!roomRef) return;
  // Reset room state — keep players, clear seed
  roomRef.update({
    state: 'selecting',
    seed: null,
    winner: null,
  });
  // Clear local race state
  APP.raceResult = null;
  APP.raceRenderer = null;
  showScreen('select-screen');
}

function launchConfetti() {
  const container = document.getElementById('confetti-container');
  container.innerHTML = '';
  const colors = ['#FFD700', '#FF1493', '#00FFFF', '#FF4500', '#7FFF00', '#8A2BE2'];

  for (let i = 0; i < 60; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + '%';
    piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDelay = Math.random() * 2 + 's';
    piece.style.animationDuration = (2 + Math.random() * 3) + 's';
    container.appendChild(piece);
  }
}

// ============================================
// ROOM UPDATE HANDLER
// ============================================

function handleRoomUpdate(room) {
  APP.room = room;

  switch (room.state) {
    case 'selecting':
      if (APP.screen === 'select-screen' || APP.screen === 'lobby-screen') {
        updateCharacterGrid(room);
      }
      break;

    case 'intro':
      if (APP.screen !== 'intro-screen') {
        playIntro(room);
      }
      break;

    case 'racing':
      if (APP.screen !== 'race-screen') {
        startRaceAnimation(room);
      }
      break;

    case 'finished':
      // Already handled by race finish callback
      break;
  }
}

// ============================================
// UTILITIES
// ============================================

function shakeElement(el) {
  el.classList.add('shake-input');
  setTimeout(() => el.classList.remove('shake-input'), 400);
}

// ============================================
// LANDING RUNNER
// ============================================

function startLandingRunner() {
  const canvas = document.getElementById('landing-runner-canvas');
  if (!canvas || !SPRITE.loaded) return;

  const ctx = canvas.getContext('2d');
  const runnerHeight = 50;
  const scale = runnerHeight / SPRITE.frameHeight;
  const fw = SPRITE.frameWidth * scale;
  const fh = SPRITE.frameHeight * scale;

  // Create a white silhouette: keep only saturated pixels (the runner), drop the gray/white background
  const whiteSprite = (function() {
    const c = document.createElement('canvas');
    c.width = SPRITE.baseImage.width;
    c.height = SPRITE.baseImage.height;
    const cx = c.getContext('2d');
    cx.drawImage(SPRITE.baseImage, 0, 0);
    const imageData = cx.getImageData(0, 0, c.width, c.height);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10) continue;
      const r = d[i], g = d[i+1], b = d[i+2];
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      if (sat < 0.2) {
        // Low saturation = background, make transparent
        d[i + 3] = 0;
      } else {
        // Runner pixel = make white
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
      }
    }
    cx.putImageData(imageData, 0, 0);
    return c;
  })();

  let x = -fw;
  let frame = 0;
  let tick = 0;
  let animId = null;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = fh + 4;
  }
  resize();
  window.addEventListener('resize', resize);

  function drawWhiteFrame(frameIndex, dx, dy) {
    const sx = frameIndex * SPRITE.frameWidth;
    ctx.drawImage(
      whiteSprite,
      sx, 0, SPRITE.frameWidth, SPRITE.frameHeight,
      dx, dy, fw, fh
    );
  }

  function loop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const y = canvas.height - fh;
    drawWhiteFrame(frame, x, y);

    // Advance position
    x += 1.5;
    if (x > canvas.width + fw) {
      x = -fw;
    }

    // Animate frames
    tick++;
    if (tick % 6 === 0) {
      frame = (frame + 1) % SPRITE.frameCount;
    }

    animId = requestAnimationFrame(loop);
  }

  loop();

  // Stop when leaving landing screen
  const origShowScreen = showScreen;
  showScreen = function(screenId) {
    if (screenId !== 'landing-screen' && animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
    origShowScreen(screenId);
  };
}

// ============================================
// INIT
// ============================================

async function init() {
  // Init Firebase
  initFirebase();

  // Set room update callback
  setRoomUpdateCallback(handleRoomUpdate);

  // Load sprites
  await loadSpriteSheet();

  // Build character grid (will be populated when entering select screen)
  buildCharacterGrid();

  // Start idle runner on landing
  startLandingRunner();

  // Wire up buttons
  document.getElementById('create-btn').addEventListener('click', handleCreate);
  document.getElementById('join-btn').addEventListener('click', handleJoin);
  document.getElementById('join-code-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleJoin();
  });
  document.getElementById('host-proceed-btn').addEventListener('click', handleHostProceed);
  document.getElementById('start-race-btn').addEventListener('click', startRace);
  document.getElementById('confirm-select-btn').addEventListener('click', confirmSelection);
  document.getElementById('cancel-select-btn').addEventListener('click', cancelSelection);
  document.getElementById('book-title-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmSelection();
  });

  // Handle resize
  window.addEventListener('resize', () => {
    if (APP.raceRenderer) APP.raceRenderer.resize();
  });

  // Check for room code in URL
  const urlRoom = new URLSearchParams(window.location.search).get('room');
  if (urlRoom) {
    document.getElementById('join-code-input').value = urlRoom.toUpperCase();
  }

  // Show landing
  showScreen('landing-screen');
}

// Start when DOM is ready
document.addEventListener('DOMContentLoaded', init);
