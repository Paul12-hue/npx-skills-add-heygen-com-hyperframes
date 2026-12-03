'use strict';
// ------------------------------ icons ----------------------------------------
function drawIcon(ctx, kind, x, y, s, a = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(30,24,48,0.78)'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,226,160,0.9)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#ffe7b0'; ctx.strokeStyle = '#ffe7b0'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (kind) {
    case 'door': ctx.strokeRect(-4.5, -7, 9, 14); ctx.beginPath(); ctx.arc(2, 1, 1, 0, 7); ctx.fill(); break;
    case 'knock': for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-4, 0, 3 + i * 3.5, -0.7, 0.7); ctx.stroke(); } break;
    case 'listen': ctx.beginPath(); ctx.ellipse(-2, -6, 2.6, 2, -0.4, 0, 7); ctx.fill(); ctx.fillRect(0, -13 + 4, 1.4, 4); ctx.beginPath(); ctx.ellipse(-2, -1 + 3, 2.6, 2, -0.4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(0.5, 2); ctx.lineTo(0.5, -6); ctx.lineTo(5, -8); ctx.stroke(); break;
    case 'note': ctx.beginPath(); ctx.ellipse(-2, 4, 3, 2.2, -0.4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(0.8, 4); ctx.lineTo(0.8, -7); ctx.lineTo(5, -4); ctx.stroke(); break;
    case 'flame': ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(6, -1, 4, 4); ctx.quadraticCurveTo(0, 8, -4, 4); ctx.quadraticCurveTo(-6, -1, 0, -8); ctx.fill(); break;
    case 'sit': ctx.beginPath(); ctx.moveTo(-5, -7); ctx.lineTo(-5, 7); ctx.moveTo(-5, 1); ctx.lineTo(5, 1); ctx.lineTo(5, 7); ctx.stroke(); break;
    case 'paw': ctx.beginPath(); ctx.ellipse(0, 3, 4, 3.2, 0, 0, 7); ctx.fill(); for (const [px, py] of [[-5, -2], [-2, -5], [2, -5], [5, -2]]) { ctx.beginPath(); ctx.arc(px, py, 1.6, 0, 7); ctx.fill(); } break;
    case 'cup': ctx.strokeRect(-5, -2, 8, 8); ctx.beginPath(); ctx.arc(4, 2, 2.6, -1.3, 1.3); ctx.stroke(); for (const sx of [-3, 0]) { ctx.beginPath(); ctx.moveTo(sx, -4); ctx.quadraticCurveTo(sx + 2, -7, sx, -10); ctx.stroke(); } break;
    case 'book': ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(-7, -6); ctx.lineTo(-7, 5); ctx.lineTo(0, 7); ctx.lineTo(7, 5); ctx.lineTo(7, -6); ctx.closePath(); ctx.moveTo(0, -4); ctx.lineTo(0, 7); ctx.stroke(); break;
    case 'sparkle': ctx.beginPath(); for (let i = 0; i < 8; i++) { const a2 = i * Math.PI / 4, r = i % 2 ? 3 : 8; ctx.lineTo(Math.cos(a2) * r, Math.sin(a2) * r); } ctx.closePath(); ctx.fill(); break;
    case 'hand': ctx.beginPath(); ctx.ellipse(0, 2, 5, 5.5, 0, 0, 7); ctx.fill(); for (let i = 0; i < 4; i++) { ctx.fillRect(-4.5 + i * 2.6, -7, 1.9, 6); } break;
    case 'warm': ctx.beginPath(); ctx.ellipse(0, 4, 6, 3, 0, 0, 7); ctx.fill(); for (const sx of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(sx, 0); ctx.quadraticCurveTo(sx + 2, -4, sx, -8); ctx.stroke(); } break;
    case 'light': ctx.beginPath(); ctx.arc(0, -2, 5, 0, 7); ctx.fill(); ctx.fillRect(-2.5, 3, 5, 4); break;
    case 'shake': ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 4); ctx.lineTo(-6, 4); ctx.closePath(); ctx.fill(); ctx.fillRect(-1, 4, 2, 4); for (const sx of [-9, 9]) { ctx.beginPath(); ctx.moveTo(sx, -4); ctx.lineTo(sx * 0.8, 2); ctx.stroke(); } break;
    case 'carrot': ctx.fillStyle = '#ffb060'; ctx.beginPath(); ctx.moveTo(-7, -2); ctx.lineTo(7, 0); ctx.lineTo(-7, 3); ctx.closePath(); ctx.fill(); break;
    case 'drop': ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(6, 1, 0, 6); ctx.quadraticCurveTo(-6, 1, 0, -8); ctx.stroke(); break;
    case 'wave': ctx.beginPath(); ctx.ellipse(0, 3, 4, 4.5, 0, 0, 7); ctx.fill(); for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 2, 7 + i * 0, -2.2 + i * 0.4, -1.9 + i * 0.4); ctx.stroke(); } ctx.fillRect(-3.5, -6, 1.8, 6); ctx.fillRect(-1, -7, 1.8, 7); ctx.fillRect(1.6, -6, 1.8, 6); break;
  }
  ctx.restore();
}

