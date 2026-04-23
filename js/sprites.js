// Sprite system — loads the base sprite sheet, recolors for each character,
// and draws pixel accessories on top

const SPRITE = {
  frameCount: 9,
  frameWidth: 0,   // calculated on load
  frameHeight: 0,  // calculated on load
  baseImage: null,
  characterCanvases: {}, // cached recolored sprite sheets per character
  loaded: false,
};

function loadSpriteSheet() {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      SPRITE.baseImage = img;
      SPRITE.frameWidth = Math.floor(img.width / SPRITE.frameCount);
      SPRITE.frameHeight = img.height;
      SPRITE.loaded = true;

      // Pre-render all character variants
      CHARACTERS.forEach((char) => {
        SPRITE.characterCanvases[char.id] = recolorSprite(char);
      });

      resolve();
    };
    img.onerror = reject;
    img.src = 'assets/spritesheet.png';
  });
}

function recolorSprite(character) {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE.baseImage.width;
  canvas.height = SPRITE.baseImage.height;
  const ctx = canvas.getContext('2d');

  // Draw base sprite
  ctx.drawImage(SPRITE.baseImage, 0, 0);

  // Get pixel data and tint to character's single color
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  // Parse the character's tint color
  const tint = hexToRgb(character.color);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    // Skip transparent pixels
    if (a < 10) continue;

    // Strip the white/gray background using saturation check
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    if (sat < 0.2) {
      // Low saturation = background pixel, make transparent
      data[i + 3] = 0;
      continue;
    }

    // Convert to grayscale (perceived luminance)
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    const t = gray / 255; // 0 = dark, 1 = bright

    // Tint: blend from dark version of color to bright version
    // Dark areas get the character color, bright areas get a lighter tint
    data[i]     = Math.round(tint.r * t + tint.r * 0.15 * (1 - t));
    data[i + 1] = Math.round(tint.g * t + tint.g * 0.15 * (1 - t));
    data[i + 2] = Math.round(tint.b * t + tint.b * 0.15 * (1 - t));
  }

  ctx.putImageData(imageData, 0, 0);

  return canvas;
}

function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16),
  };
}

function drawAccessory(ctx, type, frameIndex, character) {
  const fx = frameIndex * SPRITE.frameWidth;
  const headX = fx + Math.floor(SPRITE.frameWidth * 0.45);
  const headY = Math.floor(SPRITE.frameHeight * 0.05);
  const px = Math.max(1, Math.floor(SPRITE.frameWidth / 20)); // pixel size (bigger for visibility)

  switch (type) {
    case 'cowboy':
      // Cowboy hat
      ctx.fillStyle = '#8B4513';
      // Brim
      ctx.fillRect(headX - 4 * px, headY - 1 * px, 10 * px, 2 * px);
      // Crown
      ctx.fillStyle = '#A0522D';
      ctx.fillRect(headX - 2 * px, headY - 5 * px, 6 * px, 4 * px);
      // Band
      ctx.fillStyle = '#FFD700';
      ctx.fillRect(headX - 2 * px, headY - 2 * px, 6 * px, 1 * px);
      break;

    case 'tophat':
      // Top hat
      ctx.fillStyle = '#1a1a2e';
      ctx.fillRect(headX - 3 * px, headY - 1 * px, 8 * px, 2 * px); // brim
      ctx.fillRect(headX - 1 * px, headY - 7 * px, 4 * px, 6 * px); // crown
      // Band
      ctx.fillStyle = '#9B59B6';
      ctx.fillRect(headX - 1 * px, headY - 2 * px, 4 * px, 1 * px);
      break;

    case 'headband':
      // 80s sweatband
      ctx.fillStyle = '#FF1493';
      ctx.fillRect(headX - 3 * px, headY + 2 * px, 8 * px, 2 * px);
      // Stripe
      ctx.fillStyle = '#00FFFF';
      ctx.fillRect(headX - 3 * px, headY + 3 * px, 8 * px, 1 * px);
      break;

    case 'luchador':
      // Luchador mask outline around head area
      ctx.fillStyle = '#DC143C';
      ctx.fillRect(headX - 3 * px, headY, 2 * px, 6 * px); // left
      ctx.fillRect(headX + 3 * px, headY, 2 * px, 6 * px); // right
      ctx.fillRect(headX - 1 * px, headY - 1 * px, 4 * px, 1 * px); // top
      // Eye holes
      ctx.fillStyle = '#FFD700';
      ctx.fillRect(headX - 1 * px, headY + 2 * px, 1 * px, 1 * px);
      ctx.fillRect(headX + 2 * px, headY + 2 * px, 1 * px, 1 * px);
      break;

    case 'glasses':
      // Big nerdy glasses
      ctx.fillStyle = '#1a1a1a';
      // Left lens
      ctx.fillRect(headX - 2 * px, headY + 2 * px, 3 * px, 3 * px);
      // Right lens
      ctx.fillRect(headX + 1 * px, headY + 2 * px, 3 * px, 3 * px);
      // Bridge
      ctx.fillRect(headX, headY + 3 * px, 2 * px, 1 * px);
      // Lens shine
      ctx.fillStyle = '#87CEEB';
      ctx.fillRect(headX - 1 * px, headY + 3 * px, 1 * px, 1 * px);
      ctx.fillRect(headX + 2 * px, headY + 3 * px, 1 * px, 1 * px);
      break;

    case 'headphones':
      // DJ headphones
      ctx.fillStyle = '#333';
      // Band
      ctx.fillRect(headX - 3 * px, headY - 1 * px, 8 * px, 1 * px);
      // Left ear
      ctx.fillRect(headX - 4 * px, headY + 1 * px, 3 * px, 4 * px);
      // Right ear
      ctx.fillRect(headX + 4 * px, headY + 1 * px, 3 * px, 4 * px);
      // Highlights
      ctx.fillStyle = '#4169E1';
      ctx.fillRect(headX - 3 * px, headY + 2 * px, 1 * px, 2 * px);
      ctx.fillRect(headX + 5 * px, headY + 2 * px, 1 * px, 2 * px);
      break;

    case 'propeller':
      // Propeller beanie
      ctx.fillStyle = '#FFD700';
      ctx.fillRect(headX - 1 * px, headY - 2 * px, 4 * px, 2 * px); // cap
      // Propeller
      ctx.fillStyle = '#FF4500';
      const wobble = (frameIndex % 2 === 0) ? 0 : px;
      ctx.fillRect(headX - 3 * px + wobble, headY - 3 * px, 3 * px, 1 * px);
      ctx.fillRect(headX + 2 * px - wobble, headY - 3 * px, 3 * px, 1 * px);
      // Hub
      ctx.fillStyle = '#333';
      ctx.fillRect(headX + 1 * px, headY - 3 * px, 1 * px, 1 * px);
      break;

    case 'cape':
      // Cape flowing behind
      ctx.fillStyle = '#8B0000';
      const capeWave = frameIndex % 3;
      const bodyX = fx + Math.floor(SPRITE.frameWidth * 0.3);
      const bodyY = Math.floor(SPRITE.frameHeight * 0.25);
      ctx.fillRect(bodyX - 2 * px, bodyY, 3 * px, 8 * px + capeWave * px);
      ctx.fillStyle = '#B22222';
      ctx.fillRect(bodyX - 1 * px, bodyY + 1 * px, 1 * px, 6 * px + capeWave * px);
      // Crown
      ctx.fillStyle = '#FFD700';
      ctx.fillRect(headX - 1 * px, headY - 3 * px, 4 * px, 2 * px);
      ctx.fillRect(headX - 1 * px, headY - 4 * px, 1 * px, 1 * px);
      ctx.fillRect(headX + 1 * px, headY - 4 * px, 1 * px, 1 * px);
      ctx.fillRect(headX + 3 * px, headY - 4 * px, 1 * px, 1 * px);
      break;
  }
}

// Color conversion helpers
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;

  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
    h *= 360;
  }
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  h /= 360;
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1/3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1/3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

// Draw a single frame of a character at a position
function drawCharacterFrame(ctx, characterId, frameIndex, x, y, scale) {
  const spriteCanvas = SPRITE.characterCanvases[characterId];
  if (!spriteCanvas) return;

  const fw = SPRITE.frameWidth;
  const fh = SPRITE.frameHeight;
  const sx = frameIndex * fw;

  ctx.drawImage(
    spriteCanvas,
    sx, 0, fw, fh,
    x, y, fw * scale, fh * scale
  );
}
