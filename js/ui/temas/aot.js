// temas/aot.js — efeito visual do tema (carregado a pedido pelo tema.js com import(), só quando o tema fica ativo)
import { STORAGE_URL, obterContainerAssets, obterCanvas, redimCanvas, limparCanvas } from '../tema-fx.js';

// ── ATTACK ON TITAN — Vapor de Titans (verde/cinza, névoa) ──
let aotAnim = null;
function iniciarAot() {
  const assets = obterContainerAssets();
  assets.innerHTML = `
    <img src="${STORAGE_URL}asasliberdade.webp" class="theme-float-asset asset-left-bottom" alt="">
    <img src="${STORAGE_URL}aot.webp" class="theme-float-asset asset-right-top" alt="">
  `;
  const canvas = obterCanvas(); if (!canvas) return;
  const ctx = canvas.getContext('2d');
  redimCanvas(canvas);
  const vapores = Array.from({length:20},()=>novoVapor(canvas));
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const bg=ctx.createLinearGradient(0,0,0,canvas.height);
    bg.addColorStop(0,'rgba(8,14,6,0.5)'); bg.addColorStop(1,'rgba(15,22,10,0.75)');
    ctx.fillStyle=bg; ctx.fillRect(0,0,canvas.width,canvas.height);
    // Grade Survey Corps
    ctx.strokeStyle='rgba(80,120,60,0.04)'; ctx.lineWidth=1;
    for(let x=0;x<canvas.width;x+=60){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,canvas.height);ctx.stroke();}
    for(let y=0;y<canvas.height;y+=60){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(canvas.width,y);ctx.stroke();}
    vapores.forEach(v=>{
      v.x+=v.vx; v.y+=v.vy; v.opacity-=.002; v.radius+=.5;
      if(v.opacity<=0){Object.assign(v,novoVapor(canvas));}
      const g=ctx.createRadialGradient(v.x,v.y,0,v.x,v.y,v.radius);
      g.addColorStop(0,`rgba(180,210,160,${v.opacity})`);
      g.addColorStop(1,'transparent');
      ctx.fillStyle=g; ctx.beginPath(); ctx.arc(v.x,v.y,v.radius,0,Math.PI*2); ctx.fill();
    });
    aotAnim=requestAnimationFrame(draw);
  }
  draw();
}
function novoVapor(c){return{x:Math.random()*c.width,y:c.height*(.4+Math.random()*.6),radius:Math.random()*30+20,opacity:Math.random()*.15+.05,vx:(Math.random()-.5)*.3,vy:-(Math.random()*.4+.1)};}
function pararAot(){if(aotAnim){cancelAnimationFrame(aotAnim);aotAnim=null;}limparCanvas();}

export { iniciarAot as iniciar, pararAot as parar };
