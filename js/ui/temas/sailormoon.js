// temas/sailormoon.js — efeito visual do tema (carregado a pedido pelo tema.js com import(), só quando o tema fica ativo)
import { STORAGE_URL, obterContainerAssets, obterCanvas, redimCanvas, limparCanvas } from '../tema-fx.js';

// ── SAILOR MOON — Brilhos cósmicos e estrelas cintilantes ─────
let smAnim = null;
function iniciarSailorMoon() {
  const assets = obterContainerAssets();
  assets.innerHTML = `<img src="${STORAGE_URL}sailormoon.png" class="theme-float-asset asset-left-bottom" alt="">`;
  const canvas = obterCanvas(); if (!canvas) return;
  const ctx = canvas.getContext('2d');
  redimCanvas(canvas);
  const estrelas = Array.from({length:50}, () => novaEstrelaSM(canvas));
  let t = 0;
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const bg = ctx.createLinearGradient(0,0,0,canvas.height);
    bg.addColorStop(0,'rgba(30,5,40,0.6)'); bg.addColorStop(1,'rgba(10,2,25,0.75)');
    ctx.fillStyle=bg; ctx.fillRect(0,0,canvas.width,canvas.height);
    estrelas.forEach(p=>{
      p.y += p.vy; p.x += p.vx + Math.sin(t*.02 + p.y*.01)*.2; p.rot += p.rotV;
      if (p.y > canvas.height + 10) { Object.assign(p, novaEstrelaSM(canvas)); p.y = -10; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = Math.abs(Math.sin(t*0.01 + p.phase)) * p.opacity;
      ctx.fillStyle = p.cor;
      ctx.beginPath();
      for(let i=0; i<4; i++) {
        ctx.rotate(Math.PI/2);
        ctx.lineTo(0, p.size); ctx.lineTo(p.size*0.3, p.size*0.3);
      }
      ctx.closePath(); ctx.fill(); ctx.restore();
    });
    ctx.globalAlpha = 1; t++; smAnim = requestAnimationFrame(draw);
  }
  draw();
}
function novaEstrelaSM(c){
  const cores = ['#ff85a2','#ffd6e8','#ffe885','#f6d6ff'];
  return {
    x: Math.random()*c.width, y: Math.random()*c.height,
    size: Math.random()*5+3, opacity: Math.random()*.6+.4,
    vx: (Math.random()-.5)*0.2, vy: Math.random()*0.4+0.2,
    rot: Math.random()*Math.PI*2, rotV: (Math.random()-.5)*0.02,
    phase: Math.random()*Math.PI*2, cor: cores[Math.floor(Math.random()*cores.length)]
  };
}
function pararSailorMoon(){if(smAnim){cancelAnimationFrame(smAnim);smAnim=null;}limparCanvas();}

export { iniciarSailorMoon as iniciar, pararSailorMoon as parar };
