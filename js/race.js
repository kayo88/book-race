// Race simulation engine
// Takes a seed + list of runners, produces a deterministic 75-second race

const RACE_DURATION = 75; // seconds
const RACE_FPS = 60;
const TOTAL_FRAMES = RACE_DURATION * RACE_FPS;
const TRACK_LENGTH = 10000; // abstract units
const LANE_COUNT = 8;

function simulateRace(seed, runners) {
  const rng = createRNG(seed);

  // Each runner gets position data for every frame
  const raceData = runners.map((runner, lane) => ({
    ...runner,
    lane: lane,
    positions: new Float32Array(TOTAL_FRAMES),
    speeds: new Float32Array(TOTAL_FRAMES),
    stumbles: [],  // frames where runner stumbles
    surges: [],    // frames where runner surges ahead
  }));

  // Determine winner first (from seed), then shape the race to be dramatic
  const winnerIndex = Math.floor(rng() * runners.length);

  // Generate base speed profiles for each runner
  // Use segments of ~2 seconds each
  const segmentFrames = RACE_FPS * 2; // 2 seconds per segment
  const segmentCount = Math.ceil(TOTAL_FRAMES / segmentFrames);

  raceData.forEach((runner, idx) => {
    let position = 0;
    let currentSpeed = 1.0;

    for (let seg = 0; seg < segmentCount; seg++) {
      // Random speed factor for this segment
      let speedFactor = 0.7 + rng() * 0.6; // 0.7 to 1.3

      // Give winner slight bias in later segments
      if (idx === winnerIndex && seg > segmentCount * 0.6) {
        speedFactor += 0.05 + rng() * 0.1;
      }

      // Random events
      const eventRoll = rng();
      if (eventRoll < 0.08) {
        // Stumble — slow down for this segment
        speedFactor *= 0.4;
        runner.stumbles.push(seg * segmentFrames);
      } else if (eventRoll > 0.92) {
        // Surge — speed boost
        speedFactor *= 1.4;
        runner.surges.push(seg * segmentFrames);
      }

      // Don't let winner stumble in the last 20%
      if (idx === winnerIndex && seg > segmentCount * 0.8 && eventRoll < 0.08) {
        speedFactor = 0.9 + rng() * 0.3;
        runner.stumbles.pop();
      }

      // Smooth speed transition
      const targetSpeed = speedFactor;
      const startFrame = seg * segmentFrames;
      const endFrame = Math.min((seg + 1) * segmentFrames, TOTAL_FRAMES);

      for (let f = startFrame; f < endFrame; f++) {
        const t = (f - startFrame) / segmentFrames;
        currentSpeed += (targetSpeed - currentSpeed) * 0.05;

        // Base movement per frame
        const baseMove = TRACK_LENGTH / TOTAL_FRAMES;
        const move = baseMove * currentSpeed;

        position += move;
        runner.positions[f] = position;
        runner.speeds[f] = currentSpeed;
      }
    }
  });

  // Normalize so winner finishes exactly at TRACK_LENGTH at the last frame
  // and everyone else finishes proportionally
  const winnerFinalPos = raceData[winnerIndex].positions[TOTAL_FRAMES - 1];
  const scale = TRACK_LENGTH / winnerFinalPos;

  // Scale everyone, but make sure winner is first
  raceData.forEach((runner, idx) => {
    const runnerFinalPos = runner.positions[TOTAL_FRAMES - 1];
    let runnerScale = scale;

    // If non-winner would end up ahead, slow them down slightly
    if (idx !== winnerIndex) {
      const scaledFinal = runnerFinalPos * scale;
      if (scaledFinal >= TRACK_LENGTH) {
        runnerScale = (TRACK_LENGTH - 50 - rng() * 200) / runnerFinalPos;
      }
    }

    for (let f = 0; f < TOTAL_FRAMES; f++) {
      runner.positions[f] *= runnerScale;
    }
  });

  // Find the actual finish frame for the winner
  let finishFrame = TOTAL_FRAMES - 1;
  for (let f = 0; f < TOTAL_FRAMES; f++) {
    if (raceData[winnerIndex].positions[f] >= TRACK_LENGTH) {
      finishFrame = f;
      break;
    }
  }

  return {
    raceData,
    winnerIndex,
    finishFrame,
    totalFrames: TOTAL_FRAMES,
    trackLength: TRACK_LENGTH,
  };
}

// Get positions at a specific frame, sorted by position (for leaderboard)
function getStandingsAtFrame(raceResult, frame) {
  return raceResult.raceData
    .map((runner, idx) => ({
      ...runner,
      index: idx,
      position: runner.positions[Math.min(frame, TOTAL_FRAMES - 1)],
      speed: runner.speeds[Math.min(frame, TOTAL_FRAMES - 1)],
    }))
    .sort((a, b) => b.position - a.position);
}

// Race renderer — draws the race on a canvas
class RaceRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.raceResult = null;
    this.currentFrame = 0;
    this.running = false;
    this.onFinish = null;
    this.bgOffset = 0;
    // Track visual config
    this.laneHeight = 0;
    this.trackTop = 0;
    this.scale = 1;

    this.resize();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.ctx.scale(dpr, dpr);
    this.width = rect.width;
    this.height = rect.height;

    this.laneHeight = Math.floor(this.height / (LANE_COUNT + 2));
    this.trackTop = this.laneHeight;

    // Scale sprites to fit within a lane
    if (SPRITE.loaded && SPRITE.frameHeight > 0) {
      this.scale = (this.laneHeight * 0.85) / SPRITE.frameHeight;
    }
  }

  setRaceResult(result) {
    this.raceResult = result;
    this.currentFrame = 0;
  }

  start() {
    this.running = true;
    this.currentFrame = 0;
    this.startTimestamp = null;
    requestAnimationFrame((ts) => this.tick(ts));
  }

  stop() {
    this.running = false;
  }

  tick(timestamp) {
    if (!this.running) return;

    // Use absolute elapsed time so all screens stay in sync
    if (!this.startTimestamp) this.startTimestamp = timestamp;
    const elapsed = (timestamp - this.startTimestamp) / 1000;
    this.currentFrame = Math.min(Math.floor(elapsed * RACE_FPS), this.raceResult.finishFrame);

    this.render();

    if (this.currentFrame >= this.raceResult.finishFrame) {
      this.running = false;
      if (this.onFinish) {
        setTimeout(() => this.onFinish(this.raceResult.winnerIndex), 500);
      }
      return;
    }

    requestAnimationFrame((ts) => this.tick(ts));
  }

  render() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    // Clear
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, w, h);

    // Calculate camera position (follow the middle of the pack)
    const standings = getStandingsAtFrame(this.raceResult, this.currentFrame);
    const midRunner = standings[Math.floor(standings.length / 2)];
    const cameraPos = midRunner.position - TRACK_LENGTH * 0.3;

    // Draw track background
    this.drawTrack(ctx, w, h, cameraPos);

    // Draw finish line
    const finishX = this.worldToScreen(TRACK_LENGTH, cameraPos, w);
    if (finishX > -20 && finishX < w + 20) {
      this.drawFinishLine(ctx, finishX, h);
    }

    // Draw runners
    this.raceResult.raceData.forEach((runner, idx) => {
      const pos = runner.positions[this.currentFrame];
      const speed = runner.speeds[this.currentFrame];
      const x = this.worldToScreen(pos, cameraPos, w);
      const y = this.trackTop + idx * this.laneHeight;

      // Lane separator
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(0, y + this.laneHeight);
      ctx.lineTo(w, y + this.laneHeight);
      ctx.stroke();

      // Determine animation frame from speed and current frame
      const animSpeed = Math.max(1, Math.floor(8 / Math.max(0.3, speed)));
      const spriteFrame = Math.floor(this.currentFrame / animSpeed) % SPRITE.frameCount;

      // Draw sprite
      if (SPRITE.loaded) {
        const spriteH = SPRITE.frameHeight * this.scale;
        const spriteW = SPRITE.frameWidth * this.scale;
        const drawY = y + (this.laneHeight - spriteH) / 2;

        // Speed lines when fast
        if (speed > 1.1) {
          ctx.strokeStyle = `rgba(255,255,255,${(speed - 1) * 0.3})`;
          ctx.lineWidth = 1;
          for (let i = 0; i < 3; i++) {
            const lx = x - 10 - i * 15;
            const ly = drawY + spriteH * 0.3 + i * spriteH * 0.2;
            ctx.beginPath();
            ctx.moveTo(lx, ly);
            ctx.lineTo(lx - 10 - speed * 5, ly);
            ctx.stroke();
          }
        }

        // Stumble flash
        const isStumbling = runner.stumbles.some(
          (sf) => this.currentFrame >= sf && this.currentFrame < sf + 30
        );
        if (isStumbling && this.currentFrame % 6 < 3) {
          ctx.globalAlpha = 0.5;
        }

        // Surge glow
        const isSurging = runner.surges.some(
          (sf) => this.currentFrame >= sf && this.currentFrame < sf + 60
        );
        if (isSurging) {
          ctx.shadowColor = '#FFD700';
          ctx.shadowBlur = 15;
        }

        drawCharacterFrame(ctx, runner.characterId, spriteFrame, x, drawY, this.scale);

        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;

        // Name + book above runner
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(runner.playerName, x + spriteW / 2, drawY - 12);
        ctx.font = '9px monospace';
        ctx.fillStyle = '#aaa';
        const bookText = runner.bookTitle.length > 20
          ? runner.bookTitle.substring(0, 18) + '...'
          : runner.bookTitle;
        ctx.fillText(bookText, x + spriteW / 2, drawY - 2);
      }
    });

    // Draw position tracker (right side)
    this.drawLeaderboard(ctx, standings, w, h);

    // Draw progress bar at top
    this.drawProgressBar(ctx, w);

    // Draw timer
    const elapsed = this.currentFrame / RACE_FPS;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(formatTime(elapsed), w - 15, 20);
  }

  worldToScreen(worldPos, cameraPos, screenWidth) {
    const viewWidth = TRACK_LENGTH * 0.5; // how much track is visible
    return ((worldPos - cameraPos) / viewWidth) * screenWidth;
  }

  drawTrack(ctx, w, h, cameraPos) {
    // Ground
    ctx.fillStyle = '#2d1b4e';
    ctx.fillRect(0, this.trackTop, w, this.laneHeight * LANE_COUNT);

    // Scrolling ground lines for speed feel
    const lineSpacing = 80;
    const offsetPx = (cameraPos * 0.5) % lineSpacing;
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let x = -offsetPx; x < w; x += lineSpacing) {
      ctx.beginPath();
      ctx.moveTo(x, this.trackTop);
      ctx.lineTo(x, this.trackTop + this.laneHeight * LANE_COUNT);
      ctx.stroke();
    }
  }

  drawFinishLine(ctx, x, h) {
    const squareSize = 8;
    const top = this.trackTop;
    const bottom = top + this.laneHeight * LANE_COUNT;

    for (let row = 0; row < (bottom - top) / squareSize; row++) {
      for (let col = 0; col < 3; col++) {
        const isWhite = (row + col) % 2 === 0;
        ctx.fillStyle = isWhite ? '#fff' : '#111';
        ctx.fillRect(
          x + col * squareSize,
          top + row * squareSize,
          squareSize,
          squareSize
        );
      }
    }

    // "FINISH" text
    ctx.fillStyle = '#FFD700';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', x + squareSize * 1.5, top - 8);
  }

  drawLeaderboard(ctx, standings, w, h) {
    const boxW = 130;
    const boxH = standings.length * 18 + 24;
    const boxX = w - boxW - 10;
    const boxY = 30;

    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.fillStyle = '#FFD700';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('STANDINGS', boxX + 8, boxY + 14);

    standings.forEach((runner, pos) => {
      const y = boxY + 28 + pos * 18;
      const posColors = ['#FFD700', '#C0C0C0', '#CD7F32'];
      ctx.fillStyle = posColors[pos] || '#888';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`${pos + 1}.`, boxX + 8, y);
      ctx.fillStyle = '#fff';
      ctx.font = '10px monospace';
      const name = runner.playerName.length > 12
        ? runner.playerName.substring(0, 10) + '..'
        : runner.playerName;
      ctx.fillText(name, boxX + 28, y);
    });
  }

  drawProgressBar(ctx, w) {
    const progress = this.currentFrame / this.raceResult.finishFrame;
    const barW = w * 0.4;
    const barH = 4;
    const barX = (w - barW) / 2;
    const barY = 6;

    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = '#FFD700';
    ctx.fillRect(barX, barY, barW * progress, barH);
  }
}

// Get final standings with projected finish times for all runners
function getFinalStandings(raceResult) {
  const finishFrame = raceResult.finishFrame;
  const winnerTime = finishFrame / RACE_FPS;

  return raceResult.raceData
    .map((runner, idx) => {
      const pos = runner.positions[finishFrame];
      const projectedTime = idx === raceResult.winnerIndex
        ? winnerTime
        : winnerTime * (TRACK_LENGTH / Math.max(1, pos));
      return {
        characterId: runner.characterId,
        playerName: runner.playerName,
        bookTitle: runner.bookTitle,
        color: runner.color,
        finishTime: projectedTime,
        place: 0, // filled after sort
      };
    })
    .sort((a, b) => a.finishTime - b.finishTime)
    .map((r, i) => ({ ...r, place: i + 1 }));
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 100);
  return `${m}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
}
