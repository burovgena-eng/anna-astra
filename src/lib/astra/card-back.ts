export function drawOrnamentFrame(x: CanvasRenderingContext2D, w: number, h: number) {
  x.strokeStyle = '#C9A96A'; x.lineWidth = 3; x.strokeRect(20, 20, w - 40, h - 40);
  x.strokeStyle = 'rgba(201,169,106,.55)'; x.lineWidth = 1.5; x.strokeRect(34, 34, w - 68, h - 68);
  x.strokeStyle = '#E9CF9C'; x.lineWidth = 2;
  ([[20, 20, 1, 1], [w - 20, 20, -1, 1], [20, h - 20, 1, -1], [w - 20, h - 20, -1, -1]] as const).forEach(k => {
    x.beginPath(); x.moveTo(k[0] + 34 * k[2], k[1]); x.lineTo(k[0], k[1]); x.lineTo(k[0], k[1] + 34 * k[3]); x.stroke();
  });
}

export function paintCardBack() {
  const w = 512, h = 864;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#10131f'; x.fillRect(0, 0, w, h);
  const vg = x.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 540);
  vg.addColorStop(0, 'rgba(216,183,118,.10)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = vg; x.fillRect(0, 0, w, h);
  drawOrnamentFrame(x, w, h);
  const cx = w / 2, cy = h / 2;
  x.strokeStyle = 'rgba(233,207,156,.85)'; x.lineWidth = 2;
  x.beginPath(); x.arc(cx, cy, 150, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(cx, cy, 110, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 1.2;
  for (let i = 0; i < 24; i++) {
    const aa = i / 24 * Math.PI * 2;
    x.beginPath(); x.moveTo(cx + Math.cos(aa) * 110, cy + Math.sin(aa) * 110); x.lineTo(cx + Math.cos(aa) * 150, cy + Math.sin(aa) * 150); x.stroke();
  }
  x.fillStyle = 'rgba(233,207,156,.9)';
  for (let i = 0; i < 8; i++) {
    const aa = i / 8 * Math.PI * 2, L = i % 2 ? 58 : 96;
    x.beginPath(); x.moveTo(cx, cy);
    x.lineTo(cx + Math.cos(aa - 0.1) * L, cy + Math.sin(aa - 0.1) * L);
    x.lineTo(cx + Math.cos(aa) * L * 1.12, cy + Math.sin(aa) * L * 1.12);
    x.lineTo(cx + Math.cos(aa + 0.1) * L, cy + Math.sin(aa + 0.1) * L);
    x.closePath(); x.fill();
  }
  x.beginPath(); x.arc(cx, cy, 16, 0, Math.PI * 2); x.fill();
  return c
}
