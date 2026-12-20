// temas/chainsawman.js — efeito visual do tema (carregado a pedido pelo tema.js com import(), só quando o tema fica ativo)
import { STORAGE_URL, obterContainerAssets, obterCanvas, redimCanvas, limparCanvas } from '../tema-fx.js';

// ── CHAINSAW MAN — Faíscas industriais e salpicos de sangue ──
let csmAnim = null;
function iniciarChainsawMan() {
  const assets = obterContainerAssets();
  assets.innerHTML = `<img src="${STORAGE_URL}pochita.png" class="theme-float-asset asset-left-bottom" alt="">`;
  const canvas = obterCanvas(); if (!canvas) return;
  const ctx = canvas.getContext('2d');
  redimCanvas(canvas);
  const faiscas = Array.from({length:40}, () => novaFaiscaCSM(canvas));
  const gotas = Array.from({length:20}, () => novaGotaCSM(canvas));
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const bg = ctx.createLinearGradient(0,0,canvas.width,canvas.height);
    bg.addColorStop(0,'rgba(5,5,5,0.75)'); bg.addColorStop(1,'rgba(25,10,0,0.85)');
    ctx.fillStyle=bg; ctx.fillRect(0,0,canvas.width,canvas.height);
    
    faiscas.forEach(f=>{
      f.x += f.vx; f.y += f.vy; f.life -= f.decay;
      if (f.life <= 0) { Object.assign(f, novaFaiscaCSM(canvas)); }
      ctx.save(); ctx.globalAlpha = f.life;
      ctx.shadowBlur = 8; ctx.shadowColor = '#ff5500';
      ctx.fillStyle = '#ff8800';
      ctx.fillRect(f.x, f.y, f.w, f.h);
      ctx.restore();
    });

    gotas.forEach(g=>{
      g.x += g.vx; g.y += g.vy;
      if (g.y > canvas.height + 10) { Object.assign(g, novaGotaCSM(canvas)); }
      ctx.save(); ctx.globalAlpha = g.opacity;
      ctx.fillStyle = '#8b0000';
      ctx.beginPath();
      ctx.ellipse(g.x, g.y, g.size*0.6, g.size*1.8, Math.PI/6, 0, Math.PI*2);
      ctx.fill(); ctx.restore();
    });

    ctx.globalAlpha = 1; csmAnim = requestAnimationFrame(draw);
  }
  draw();
}
function novaFaiscaCSM(c){
  return {
    x: Math.random()*c.width, y: c.height + 10,
    w: Math.random()*2+1, h: Math.random()*8+4,
    vx: (Math.random()-.5)*3, vy: -(Math.random()*6+4),
    life: 1.0, decay: Math.random()*0.02+0.01
  };
}
function novaGotaCSM(c){
  return {
    x: Math.random()*c.width, y: -20,
    size: Math.random()*3+2,
    vx: Math.random()*1+0.5, vy: Math.random()*4+5,
    opacity: Math.random()*0.6+0.2
  };
}
function pararChainsawMan(){if(csmAnim){cancelAnimationFrame(csmAnim);csmAnim=null;}limparCanvas();}

export { iniciarChainsawMan as iniciar, pararChainsawMan as parar };
