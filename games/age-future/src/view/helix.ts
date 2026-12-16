// The spinning DNA ladder.
import { PHOTO_H, PHOTO_W } from '../sim/face';
import { Dna, partner } from '../sim/fun';

/** `grown` (0..1) is how much of the ladder has appeared. */
export function drawHelix(ctx: CanvasRenderingContext2D, dna: Dna, time: number, grown: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, PHOTO_W, PHOTO_H);
  ctx.fillStyle = 'rgba(6,16,36,.82)';
  ctx.fillRect(0, 0, PHOTO_W, PHOTO_H);
  const colour = (l: string) => dna.colours['ATCG'.indexOf(l)];
  const n = dna.letters.length, gap = (PHOTO_H - 90) / (n - 1), mid = PHOTO_W / 2;
  const dots: { x: number; y: number; z: number; l: string }[] = [];
  ctx.lineCap = 'round';
  ctx.lineWidth = 11;
  for (let i = 0; i < Math.ceil(n * grown); i++) {
    const y = 45 + i * gap, turn = time * 1.1 + i * 0.42, l = dna.letters[i];
    const x = Math.cos(turn) * 190, z = Math.sin(turn);
    for (const [s, letter] of [[1, l], [-1, partner(l)]] as const) {
      ctx.globalAlpha = 0.65 + 0.35 * z * s;
      ctx.strokeStyle = colour(letter);
      ctx.beginPath();
      ctx.moveTo(mid, y);
      ctx.lineTo(mid + x * s, y);
      ctx.stroke();
      dots.push({ x: mid + x * s, y, z: z * s, l: letter });
    }
  }
  dots.sort((a, b) => a.z - b.z); // far ones first
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const d of dots) {
    const r = 19 + d.z * 5;
    ctx.globalAlpha = 0.75 + 0.25 * d.z;
    ctx.fillStyle = colour(d.l);
    ctx.beginPath();
    ctx.arc(d.x, d.y, r, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#0a1a30';
    ctx.font = `900 ${Math.round(r * 1.2)}px system-ui, sans-serif`;
    ctx.fillText(d.l, d.x, d.y + 1);
  }
  ctx.globalAlpha = 1;
}
