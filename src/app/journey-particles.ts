import { phase, RUNE_REWRITE_END, RUNE_REWRITE_START, STAR_TEXT_SETTLED } from './journey-motion';

type Glyph = { char: string; x: number; y: number; baseline: number; size: number; font: string; color: string };
type Point = { x: number; y: number; seed: number; bearing: number; radius: number };

const runeOutlines = [
  'M.28 .86V.1M.28 .38 .71 .13M.28 .6 .71 .35', // Fehu
  'M.24 .86V.1H.53L.7 .29 .53 .47H.24L.71 .86', // Raidho
  'M.2 .18 .8 .82M.8 .18 .2 .82', // Gebo
  'M.24 .86V.1L.72 .29 .24 .48 .72 .67 .24 .86', // Berkano
  'M.32 .86V.13L.7 .47', // Laguz
  'M.5 .88V.12M.5 .12 .22 .39M.5 .12 .78 .39', // Tiwaz
  'M.5 .88V.12M.21 .17 .5 .44 .79 .17', // Algiz
];

function readGlyphs(copy: HTMLElement, bounds: DOMRect, ink: CanvasRenderingContext2D): Glyph[] {
  const glyphs: Glyph[] = [];
  const nodes = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const parent = node.parentElement;
    if (!parent || !node.textContent) continue;
    const style = getComputedStyle(parent);
    const size = parseFloat(style.fontSize);
    const tracking = parseFloat(style.letterSpacing) || 0;
    const font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
    ink.font = font;
    const metrics = ink.measureText('Hg');
    const baseline = metrics.fontBoundingBoxAscent / (metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent) || .77;
    Array.from(node.textContent).forEach((char, index) => {
      if (/\s/u.test(char)) return;
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const rect = range.getBoundingClientRect();
      if (rect.width && rect.height) glyphs.push({
        char: style.textTransform === 'uppercase' ? char.toUpperCase() : char,
        x: rect.left - bounds.left + (rect.width - tracking) * .5,
        y: rect.top - bounds.top + rect.height * .5,
        baseline: rect.height * (baseline - .5),
        size,
        font,
        color: style.color,
      });
    });
  }
  return glyphs;
}

function drawLetter(ctx: CanvasRenderingContext2D, glyph: Glyph, x: number, y: number) {
  ctx.font = glyph.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(glyph.char, x, y + glyph.baseline);
}

export function prepareJourneyParticles(stage: HTMLElement, width: number, height: number) {
  const bounds = stage.getBoundingClientRect();
  const mask = document.createElement('canvas');
  mask.width = Math.ceil(width);
  mask.height = Math.ceil(height);
  const ink = mask.getContext('2d', { willReadFrequently: true });
  if (!ink) return;
  const copies = Array.from(stage.querySelectorAll<HTMLElement>('.journey-measure .journey-copy'), copy => readGlyphs(copy, bounds, ink));
  const points: Point[] = [];
  if (ink && width && height) {
    for (const glyph of copies[0]) {
      ink.fillStyle = glyph.color;
      drawLetter(ink, glyph, glyph.x, glyph.y);
    }
    const pixels = ink.getImageData(0, 0, mask.width, mask.height).data;
    const stride = width < 600 ? 2 : 3;
    for (let y = 0; y < mask.height; y += stride) {
      for (let x = 0; x < mask.width; x += stride) {
        if (pixels[(y * mask.width + x) * 4 + 3] > 115) {
          const index = x * 13 + y * 31;
          points.push({ x, y, seed: random(index), bearing: random(index + 11) * Math.PI * 2, radius: random(index + 37) });
        }
      }
    }
  }
  const [ , before, after ] = copies;
  const count = Math.max(before.length, after.length);
  const slots = Array.from({ length: count }, (_, index) => index).sort((a, b) => random(a + 85) - random(b + 85));
  const maxParticles = width < 600 ? 760 : 1350;
  const skip = Math.max(1, Math.ceil(points.length / maxParticles));
  const sprites = ['252,220,172', '208,159,255', '158,148,255'].map(color => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const brush = sprite.getContext('2d');
    if (brush) {
      const falloff = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
      falloff.addColorStop(0, `rgba(${color},.92)`);
      falloff.addColorStop(.19, `rgba(${color},.46)`);
      falloff.addColorStop(.52, `rgba(${color},.12)`);
      falloff.addColorStop(1, `rgba(${color},0)`);
      brush.fillStyle = falloff;
      brush.fillRect(0, 0, 64, 64);
    }
    return sprite;
  });
  const runePaths = runeOutlines.map(path => new Path2D(path));
  const runeLight = runePaths.map(path => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 112;
    const light = sprite.getContext('2d');
    if (light) {
      light.translate(24, 24);
      light.scale(64, 64);
      light.lineCap = light.lineJoin = 'round';
      light.strokeStyle = '#bf72ff';
      light.shadowColor = '#a94bff';
      light.shadowBlur = 17;
      light.lineWidth = .084;
      light.stroke(path);
      light.stroke(path);
      light.shadowBlur = 5;
      light.strokeStyle = '#fff0ff';
      light.lineWidth = .038;
      light.stroke(path);
    }
    return sprite;
  });
  return { mask, points: points.filter((_, index) => index % skip === 0), sprites, before, after, slots, runePaths, runeLight };
}

function random(index: number) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function paintAssembly(ctx: CanvasRenderingContext2D, width: number, height: number, layout: NonNullable<ReturnType<typeof prepareJourneyParticles>>, progress: number, time: number) {
  if (progress < .001 || progress >= STAR_TEXT_SETTLED) return;
  const gathered = phase(progress, .002, .166);
  const fused = phase(progress, .161, .181);
  const intensity = phase(progress, .001, .026) * (1 - fused);
  const scale = Math.min(width, height);
  const fall = Math.pow(1 - gathered, 1.35);
  const residual = 14 * (1 - phase(progress, .131, .166));
  ctx.fillStyle = '#e5c4ff';
  ctx.globalAlpha = intensity * .67;
  ctx.beginPath();
  layout.points.forEach(({ x, y, seed, bearing, radius }, index) => {
    const orbit = bearing + fall * (2.1 + seed * 1.7) + Math.sin(time * .0009 + bearing) * .11;
    const distance = (residual + (.19 + radius * .9) * scale * fall) * (.38 + seed * .62);
    const px = x + Math.cos(orbit) * distance * 1.45 + Math.sin(y * .018 + gathered * 5) * 64 * fall;
    const py = y + Math.sin(orbit) * distance * .77;
    const size = .5 + seed * 1.35;
    ctx.moveTo(px + size, py);
    ctx.arc(px, py, size, 0, Math.PI * 2);
    if (index % 49 === 0) {
      const mist = (25 + seed * 45) * (.6 + fall);
      ctx.globalAlpha = intensity * .22;
      ctx.drawImage(layout.sprites[index % layout.sprites.length], px - mist / 2, py - mist / 2, mist, mist);
      ctx.globalAlpha = intensity * .67;
    }
  });
  ctx.fill();
  ctx.globalAlpha = fused;
  ctx.drawImage(layout.mask, 0, 0, width, height);
  ctx.globalAlpha = 1;
}

export function paintRuneAtmosphere(ctx: CanvasRenderingContext2D, width: number, height: number, runePaths: Path2D[], progress: number, time: number) {
  const strength = phase(progress, .765, .855) * (1 - phase(progress, .912, .943));
  if (!strength) return;
  for (let index = 0; index < 14; index++) {
    const drift = (time * .00016 + random(index + 8)) % 1;
    const x = width * (index % 2 ? .72 + random(index + 88) * .26 : .018 + random(index + 88) * .25);
    const y = height * (1.05 - drift * 1.1);
    const size = 14 + random(index + 53) * Math.min(width, height) * .092;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.rotate((index % 3 - 1) * .12);
    ctx.globalAlpha = strength * Math.sin(drift * Math.PI) ** 2 * .22;
    ctx.strokeStyle = '#d3a9ff';
    ctx.lineWidth = .039;
    ctx.shadowColor = '#b36af1';
    ctx.shadowBlur = 9;
    ctx.stroke(runePaths[index % runePaths.length]);
    ctx.restore();
  }
}

export function paintRuneRewrite(ctx: CanvasRenderingContext2D, width: number, height: number, layout: NonNullable<ReturnType<typeof prepareJourneyParticles>>, progress: number, time: number) {
  if (progress < RUNE_REWRITE_START || progress >= RUNE_REWRITE_END) return;
  const { before, after, slots, runeLight, sprites } = layout;
  slots.forEach((slot, index) => {
    const source = before[index];
    const destination = after[slot];
    const offset = random(index + 1) * .025;
    const ignite = phase(progress, .678 + offset * .7, .722 + offset * .7);
    const move = phase(progress, .715 + offset * .65, .81 + offset * .35);
    const restore = phase(progress, .815 + offset * .45, .858 + offset * .35);
    const drift = Math.sin(move * Math.PI);
    const ignition = Math.sin(ignite * Math.PI);
    const cooling = Math.sin(restore * Math.PI);
    const vibration = ignition + cooling * .45;
    const flicker = time * .046 + index * 6.29;
    const size = (source?.size ?? 12) * (1 - move) + (destination?.size ?? 12) * move;
    const x = (source?.x ?? width / 2) * (1 - move) + (destination?.x ?? width / 2) * move + (random(index * 3) - .5) * width * .51 * drift + Math.sin(flicker) * vibration * Math.min(size * .12, 4);
    const y = (source?.y ?? height / 2) * (1 - move) + (destination?.y ?? height / 2) * move + (random(index * 5 + 2) - .5) * height * .56 * drift + Math.cos(flicker * .8) * vibration * Math.min(size * .10, 3);
    const rune = phase(ignite, .40, 1) * (1 - phase(restore, 0, .52));
    if (rune > .01) {
      const spriteSize = size * 1.75;
      ctx.globalAlpha = rune * (.79 + Math.sin(flicker) * .17 * drift);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((random(index + 23) - .5) * drift);
      ctx.drawImage(runeLight[index % runeLight.length], -spriteSize * .5, -spriteSize * .5, spriteSize, spriteSize);
      ctx.restore();
    }
    const energy = ignition + cooling * .8 + drift * .2;
    if (energy > .07 && index % 2 === 0) {
      ctx.globalCompositeOperation = 'lighter';
      for (let spark = 0; spark < 2; spark++) {
        const seed = random(index * 9 + spark * 71);
        const age = (time * .0014 + seed) % 1;
        const angle = seed * Math.PI * 2 + spark;
        const distance = age * (9 + Math.min(size, 46) * 1.5);
        const ray = 2.4 + (1 - age) * 4.5;
        const sx = x + Math.cos(angle) * distance;
        const sy = y + Math.sin(angle) * distance - age * 10;
        ctx.globalAlpha = energy * (1 - age) * .87;
        ctx.drawImage(sprites[1], sx - ray / 2, sy - ray / 2, ray, ray);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    const letter = restore > 0 ? destination : source;
    if (letter) {
      const opacity = restore > 0 ? phase(restore, .52, 1) : 1 - phase(ignite, 0, .40);
      if (vibration > .03 && opacity > .01) {
        ctx.fillStyle = '#b76eff';
        ctx.globalAlpha = opacity * vibration * .38;
        const blur = Math.min(size * .05, 2.8) * vibration;
        drawLetter(ctx, letter, x - blur, y + blur * .7);
        drawLetter(ctx, letter, x + blur, y - blur * .7);
      }
      ctx.fillStyle = vibration > .05 ? '#fff1fd' : letter.color;
      ctx.globalAlpha = opacity;
      drawLetter(ctx, letter, x, y);
    }
  });
  ctx.globalAlpha = 1;
}
