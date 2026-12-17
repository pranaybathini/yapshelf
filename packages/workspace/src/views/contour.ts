/** Contours mark a topic's footprint. Only graph edges represent relationships. */
export function drawContours(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  index: number,
  hue: number,
  k: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(index * 32) * 0.51);
  ctx.lineWidth = 0.8 / k;
  ctx.strokeStyle = ctx.fillStyle = `hsl(${hue} 58% 49%)`;
  const seed = index * 7.13;
  for (let level = 8; level > 0; level--) {
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i * Math.PI) / 45;
      const r =
        radius *
        (0.25 + level * 0.112) *
        (1 + 0.085 * Math.cos(a * 3 + seed) + 0.05 * Math.sin(a * 4 + seed + level * 0.13) + 0.023 * Math.sin(a * 7 + seed));
      const px = Math.cos(a) * r * 1.21,
        py = Math.sin(a) * r * 0.89;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.globalAlpha = 0.027;
    ctx.fill();
    ctx.globalAlpha = 0.19;
    ctx.stroke();
  }
  ctx.restore();
}
