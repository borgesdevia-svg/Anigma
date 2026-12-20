// temas/bleach.js — efeito visual do tema (carregado a pedido pelo tema.js com import(), só quando o tema fica ativo)
import { STORAGE_URL, obterContainerAssets, obterCanvas, redimCanvas, limparCanvas } from '../tema-fx.js';

// ── BLEACH — Partículas de reiatsu (azul) ────────────────────
let bleachAnim = null;
function iniciarBleach() {
  const assets = obterContainerAssets();
  assets.innerHTML = `
    <img src="${STORAGE_URL}hollowmask.webp" class="theme-float-asset asset-left-bottom" alt="">
    <img src="${STORAGE_URL}shinigami.webp" class="theme-float-asset asset-right-top" alt="">
  `;
  const canvas = obterCanvas(); if (!canvas) return;
  const ctx = canvas.getContext('2d');
  redimCanvas(canvas);
  const pts = Array.from({length:60},()=>novaPtBleach(canvas));
  let t = 0;
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const bg = ctx.createLinearGradient(0,0,0,canvas.height);
    bg.addColorStop(0,'rgba(0,0,10,0.55)'); bg.addColorStop(1,'rgba(5,10,30,0.75)');
    ctx.fillStyle=bg; ctx.fillRect(0,0,canvas.width,canvas.height);
    // Lua
    const mx=canvas.width*.82,my=canvas.height*.18;
    const mg=ctx.createRadialGradient(mx,my,0,mx,my,90);
    mg.addColorStop(0,'rgba(200,220,255,0.09)'); mg.addColorStop(1,'transparent');
    ctx.fillStyle=mg; ctx.beginPath(); ctx.arc(mx,my,90,0,Math.PI*2); ctx.fill();
    pts.forEach(p=>{
      p.x+=p.vx+Math.sin(t*.02+p.y*.01)*.3; p.y+=p.vy; p.life+=.005;
      p.opacity=Math.abs(Math.sin(p.life))*.4;
      if(p.y<-10){Object.assign(p,novaPtBleach(canvas));}
      ctx.beginPath(); ctx.arc(p.x,p.y,p.size,0,Math.PI*2);
      ctx.fillStyle=`rgba(150,180,255,${p.opacity})`; ctx.fill();
    });
    t++; bleachAnim=requestAnimationFrame(draw);
  }
  draw();
}
function novaPtBleach(c){return{x:Math.random()*c.width,y:c.height+10,size:Math.random()*2+.5,opacity:Math.random()*.5+.1,vx:(Math.random()-.5)*.4,vy:-(Math.random()*.8+.2),life:Math.random()};}
function pararBleach(){if(bleachAnim){cancelAnimationFrame(bleachAnim);bleachAnim=null;}limparCanvas();}

export { iniciarBleach as iniciar, pararBleach as parar };
