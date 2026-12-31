import * as THREE from 'three';
import type { CharacterId } from '@contracts/index';

/**
 * Cached procedural 256x256 expressive cartoon CanvasTextures for all 9 characters.
 * Gracefully returns null in headless/jsdom environments where 2D canvas context
 * is unavailable, allowing all rigs to construct cleanly with zero runtime errors.
 */
const faceTextureCache = new Map<CharacterId, THREE.CanvasTexture | null>();

export interface FacePalette {
  skinHex: string;
  cheekHex: string;
  eyeIrisHex: string;
  browHex: string;
  noseHex: string;
}

export const FACE_PALETTES: Record<CharacterId, FacePalette> = {
  xiyangyang: {
    skinHex: '#fff5e4',
    cheekHex: 'rgba(251, 146, 160, 0.52)',
    eyeIrisHex: '#1e3a8a',
    browHex: '#475569',
    noseHex: '#fb7185',
  },
  meiyangyang: {
    skinHex: '#fff4ee',
    cheekHex: 'rgba(244, 114, 182, 0.58)',
    eyeIrisHex: '#be185d',
    browHex: '#9d174d',
    noseHex: '#f472b6',
  },
  lanyangyang: {
    skinHex: '#fff6df',
    cheekHex: 'rgba(251, 146, 120, 0.48)',
    eyeIrisHex: '#334155',
    browHex: '#64748b',
    noseHex: '#fda4af',
  },
  feiyangyang: {
    skinHex: '#d68c54',
    cheekHex: 'rgba(234, 88, 12, 0.36)',
    eyeIrisHex: '#1f2937',
    browHex: '#1e1b18',
    noseHex: '#9a3412',
  },
  nuanyangyang: {
    skinHex: '#ffeede',
    cheekHex: 'rgba(251, 113, 133, 0.54)',
    eyeIrisHex: '#7c2d12',
    browHex: '#78350f',
    noseHex: '#fb7185',
  },
  manyangyang: {
    skinHex: '#f9ebd8',
    cheekHex: 'rgba(248, 165, 165, 0.38)',
    eyeIrisHex: '#334155',
    browHex: '#e2e8f0',
    noseHex: '#d97767',
  },
  huitailang: {
    skinHex: '#94a3b8',
    cheekHex: 'rgba(71, 85, 105, 0.25)',
    eyeIrisHex: '#d97706',
    browHex: '#1e293b',
    noseHex: '#0f172a',
  },
  hongtailang: {
    skinHex: '#cbd5e1',
    cheekHex: 'rgba(225, 29, 72, 0.32)',
    eyeIrisHex: '#9f1239',
    browHex: '#1e1b4b',
    noseHex: '#0f172a',
  },
  xiaohuihui: {
    skinHex: '#cbd5e1',
    cheekHex: 'rgba(251, 146, 160, 0.5)',
    eyeIrisHex: '#0284c7',
    browHex: '#334155',
    noseHex: '#1e293b',
  },
};

function safeGet2DContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  // Avoid noisy jsdom stderr when HTMLCanvasElement.getContext is unimplemented
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return null;
  }
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

function drawAnimeEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  irisHex: string,
  options?: {
    sleepy?: boolean;
    fierceTilt?: number;
    glamLashes?: boolean;
    cuteLashes?: boolean;
    wolfSlant?: boolean;
  },
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (options?.fierceTilt) {
    ctx.rotate(options.fierceTilt);
  }

  // White sclera
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer eye outline
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Iris & pupil
  const irisR = Math.min(rx, ry) * 0.68;
  ctx.fillStyle = irisHex;
  ctx.beginPath();
  ctx.ellipse(0, ry * 0.06, irisR * 0.88, irisR, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.ellipse(0, ry * 0.08, irisR * 0.48, irisR * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glossy anime specular highlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-irisR * 0.34, -irisR * 0.34, irisR * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(irisR * 0.28, irisR * 0.32, irisR * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Sleepy upper eyelid for Paddi (lanyangyang)
  if (options?.sleepy) {
    ctx.fillStyle = FACE_PALETTES.lanyangyang.skinHex;
    ctx.beginPath();
    ctx.rect(-rx - 3, -ry - 3, (rx + 3) * 2, ry * 0.95);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-rx, -ry * 0.08);
    ctx.quadraticCurveTo(0, -ry * 0.25, rx, -ry * 0.08);
    ctx.stroke();
  }

  // Sly half-lid for Wolffy (huitailang)
  if (options?.wolfSlant) {
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.rect(-rx - 4, -ry - 4, (rx + 4) * 2, ry * 0.65);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-rx - 2, -ry * 0.35);
    ctx.lineTo(rx + 2, -ry * 0.25);
    ctx.stroke();
  }

  // Glamorous winged eyelashes for Wolnie (hongtailang)
  if (options?.glamLashes) {
    // Purple-crimson eyeshadow arc
    ctx.strokeStyle = 'rgba(159, 18, 57, 0.55)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, -2, rx * 1.02, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Thick black lashes
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    const dir = cx < 128 ? -1 : 1;
    for (let i = 0; i < 3; i++) {
      const lx = dir * (rx * 0.72 + i * 5);
      const ly = -ry * 0.55 - i * 4;
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.65, -ry * 0.35);
      ctx.lineTo(lx + dir * 8, ly - 5);
      ctx.stroke();
    }
  }

  // Cute eyelashes for Tibbie & Jonie
  if (options?.cuteLashes) {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    const dir = cx < 128 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(dir * rx * 0.8, -ry * 0.45);
    ctx.lineTo(dir * (rx + 9), -ry * 0.78);
    ctx.moveTo(dir * rx * 0.9, -ry * 0.12);
    ctx.lineTo(dir * (rx + 10), -ry * 0.35);
    ctx.stroke();
  }

  ctx.restore();
}

export function paintCharacterFace(ctx: CanvasRenderingContext2D, characterId: CharacterId): void {
  const pal = FACE_PALETTES[characterId];
  const W = 256;
  const H = 256;

  // Base face skin / fur fill
  ctx.fillStyle = pal.skinHex;
  ctx.fillRect(0, 0, W, H);

  // Soft radial cheek warmth / muzzle tone
  if (characterId === 'huitailang' || characterId === 'hongtailang' || characterId === 'xiaohuihui') {
    ctx.fillStyle = characterId === 'huitailang' ? '#cbd5e1' : '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(128, 178, 72, 46, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rosy cartoon cheeks
  ctx.fillStyle = pal.cheekHex;
  ctx.beginPath();
  ctx.ellipse(54, 152, 23, 13, 0, 0, Math.PI * 2);
  ctx.ellipse(202, 152, 23, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Character-specific eyes, brows, scars, spectacles, snouts, and smiles
  switch (characterId) {
    case 'xiyangyang': {
      drawAnimeEye(ctx, 88, 118, 25, 31, pal.eyeIrisHex);
      drawAnimeEye(ctx, 168, 118, 25, 31, pal.eyeIrisHex);
      // Confident arched eyebrows
      ctx.strokeStyle = pal.browHex;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(64, 76);
      ctx.quadraticCurveTo(88, 64, 110, 78);
      ctx.moveTo(146, 78);
      ctx.quadraticCurveTo(168, 64, 192, 76);
      ctx.stroke();
      // Cute sheep nose + cheerful confident grin
      ctx.fillStyle = pal.noseHex;
      ctx.beginPath();
      ctx.ellipse(128, 156, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(128, 162);
      ctx.lineTo(128, 174);
      ctx.moveTo(98, 176);
      ctx.quadraticCurveTo(128, 204, 158, 176);
      ctx.stroke();
      break;
    }

    case 'meiyangyang': {
      drawAnimeEye(ctx, 88, 120, 26, 32, pal.eyeIrisHex, { cuteLashes: true });
      drawAnimeEye(ctx, 168, 120, 26, 32, pal.eyeIrisHex, { cuteLashes: true });
      // Delicate curved brows
      ctx.strokeStyle = pal.browHex;
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(66, 78);
      ctx.quadraticCurveTo(88, 69, 108, 78);
      ctx.moveTo(148, 78);
      ctx.quadraticCurveTo(168, 69, 190, 78);
      ctx.stroke();
      // Blush sparkles
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(48, 148, 3.5, 0, Math.PI * 2);
      ctx.arc(196, 148, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Sweet tiny smile
      ctx.fillStyle = pal.noseHex;
      ctx.beginPath();
      ctx.ellipse(128, 158, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#831843';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(110, 178);
      ctx.quadraticCurveTo(128, 194, 146, 178);
      ctx.stroke();
      break;
    }

    case 'lanyangyang': {
      drawAnimeEye(ctx, 88, 124, 24, 25, pal.eyeIrisHex, { sleepy: true });
      drawAnimeEye(ctx, 168, 124, 24, 25, pal.eyeIrisHex, { sleepy: true });
      // Relaxed brows
      ctx.strokeStyle = pal.browHex;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(66, 90);
      ctx.quadraticCurveTo(88, 84, 108, 92);
      ctx.moveTo(148, 92);
      ctx.quadraticCurveTo(168, 84, 190, 90);
      ctx.stroke();
      // Sleepy "ω" sheep smile
      ctx.fillStyle = pal.noseHex;
      ctx.beginPath();
      ctx.ellipse(128, 156, 8, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(106, 176);
      ctx.quadraticCurveTo(117, 190, 128, 176);
      ctx.quadraticCurveTo(139, 190, 150, 176);
      ctx.stroke();
      break;
    }

    case 'feiyangyang': {
      drawAnimeEye(ctx, 88, 120, 24, 28, pal.eyeIrisHex, { fierceTilt: 0.12 });
      drawAnimeEye(ctx, 168, 120, 24, 28, pal.eyeIrisHex, { fierceTilt: -0.12 });
      // Thick fierce athletic eyebrows
      ctx.strokeStyle = pal.browHex;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(58, 72);
      ctx.lineTo(112, 88);
      ctx.moveTo(198, 72);
      ctx.lineTo(144, 88);
      ctx.stroke();
      // Sporty nose bandage strip
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(108, 144, 40, 13);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(108, 144, 40, 13);
      // Confident athletic smirk
      ctx.strokeStyle = '#1e1b18';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(96, 180);
      ctx.quadraticCurveTo(134, 198, 164, 172);
      ctx.stroke();
      break;
    }

    case 'nuanyangyang': {
      drawAnimeEye(ctx, 86, 118, 25, 29, pal.eyeIrisHex, { cuteLashes: true });
      drawAnimeEye(ctx, 170, 118, 25, 29, pal.eyeIrisHex, { cuteLashes: true });
      // Soft friendly brows
      ctx.strokeStyle = pal.browHex;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(64, 78);
      ctx.quadraticCurveTo(86, 68, 108, 80);
      ctx.moveTo(148, 80);
      ctx.quadraticCurveTo(170, 68, 192, 78);
      ctx.stroke();
      // Warm cheerful open smile
      ctx.fillStyle = pal.noseHex;
      ctx.beginPath();
      ctx.ellipse(128, 155, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(128, 176, 22, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      break;
    }

    case 'manyangyang': {
      drawAnimeEye(ctx, 86, 122, 20, 22, pal.eyeIrisHex);
      drawAnimeEye(ctx, 170, 122, 20, 22, pal.eyeIrisHex);
      // Bushy white elder eyebrows
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(60, 84);
      ctx.quadraticCurveTo(86, 72, 112, 86);
      ctx.moveTo(144, 86);
      ctx.quadraticCurveTo(170, 72, 196, 84);
      ctx.stroke();
      // Round golden spectacles painted onto face as crisp backup to 3D frames
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(86, 122, 31, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(170, 122, 31, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(117, 122);
      ctx.lineTo(139, 122);
      ctx.stroke();
      // Calm wise smile
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(106, 178);
      ctx.quadraticCurveTo(128, 192, 150, 178);
      ctx.stroke();
      break;
    }

    case 'huitailang': {
      drawAnimeEye(ctx, 88, 114, 24, 27, pal.eyeIrisHex, { wolfSlant: true, fierceTilt: 0.1 });
      drawAnimeEye(ctx, 168, 114, 24, 27, pal.eyeIrisHex, { wolfSlant: true, fierceTilt: -0.1 });
      // Thick jagged mischievous brows
      ctx.strokeStyle = pal.browHex;
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(56, 78);
      ctx.lineTo(112, 92);
      ctx.moveTo(200, 78);
      ctx.lineTo(144, 92);
      ctx.stroke();
      // Iconic stitched facial scar across left cheek!
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(176, 144);
      ctx.lineTo(222, 166);
      ctx.stroke();
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 4; i++) {
        const t = 0.18 + i * 0.22;
        const sx = 176 + (222 - 176) * t;
        const sy = 144 + (166 - 144) * t;
        ctx.beginPath();
        ctx.moveTo(sx - 5, sy + 7);
        ctx.lineTo(sx + 5, sy - 7);
        ctx.stroke();
      }
      // Cheeky wide grin + sharp gleaming wolf fang!
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(78, 180);
      ctx.quadraticCurveTo(128, 206, 178, 174);
      ctx.stroke();
      // White fang
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(144, 186);
      ctx.lineTo(154, 208);
      ctx.lineTo(164, 182);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      break;
    }

    case 'hongtailang': {
      drawAnimeEye(ctx, 88, 114, 25, 25, pal.eyeIrisHex, { glamLashes: true, fierceTilt: 0.08 });
      drawAnimeEye(ctx, 168, 114, 25, 25, pal.eyeIrisHex, { glamLashes: true, fierceTilt: -0.08 });
      // Sharp regal arched eyebrows
      ctx.strokeStyle = pal.browHex;
      ctx.lineWidth = 4.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(58, 82);
      ctx.quadraticCurveTo(86, 66, 114, 86);
      ctx.moveTo(198, 82);
      ctx.quadraticCurveTo(170, 66, 142, 86);
      ctx.stroke();
      // Glamorous crimson lipstick smirk
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(96, 180);
      ctx.quadraticCurveTo(128, 170, 160, 176);
      ctx.quadraticCurveTo(128, 202, 96, 180);
      ctx.fill();
      // Beauty mark
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(178, 164, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'xiaohuihui': {
      // Huge adorable sparkling cub eyes
      drawAnimeEye(ctx, 86, 118, 28, 34, pal.eyeIrisHex);
      drawAnimeEye(ctx, 170, 118, 28, 34, pal.eyeIrisHex);
      // Tiny innocent eyebrows
      ctx.strokeStyle = pal.browHex;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(66, 74);
      ctx.quadraticCurveTo(86, 66, 104, 74);
      ctx.moveTo(152, 74);
      ctx.quadraticCurveTo(170, 66, 190, 74);
      ctx.stroke();
      // Cute joyful baby-wolf smile
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(104, 178);
      ctx.quadraticCurveTo(128, 198, 152, 178);
      ctx.stroke();
      break;
    }
  }
}

/**
 * Returns a cached CanvasTexture for the specified character's face, or null
 * when running in headless/jsdom environments without a 2D canvas backend.
 */
export function getCharacterFaceTexture(characterId: CharacterId): THREE.CanvasTexture | null {
  if (faceTextureCache.has(characterId)) {
    return faceTextureCache.get(characterId) ?? null;
  }

  if (typeof document === 'undefined') {
    faceTextureCache.set(characterId, null);
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = safeGet2DContext(canvas);
  if (!ctx) {
    faceTextureCache.set(characterId, null);
    return null;
  }

  paintCharacterFace(ctx, characterId);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  faceTextureCache.set(characterId, texture);
  return texture;
}
