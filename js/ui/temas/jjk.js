// temas/jjk.js — efeito visual do tema (carregado a pedido pelo tema.js com import(), só quando o tema fica ativo)
import { STORAGE_URL, obterContainerAssets, obterCanvas, redimCanvas, limparCanvas } from '../tema-fx.js';

// ── JJK — Energia Amaldiçoada (roxo/preto) ──────────────────
let jjkAnim = null;
function iniciarJJK() {
  const assets = obterContainerAssets();
  assets.innerHTML = `
    <img src="${STORAGE_URL}fingersukuna.webp" class="theme-float-asset asset-left-bottom" alt="">
    <img src="${STORAGE_URL}oculos_gojo.webp" class="theme-float-asset asset-right-top" alt="">
  `;
  const canvas = obterCanvas(); if (!canvas) return;
  const ctx = canvas.getContext('2d');
  redimCanvas(canvas);
  const orbs = Array.from({length:12},()=>novoOrbeJJK(canvas));
  let t=0;
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='rgba(4,0,10,0.7)'; ctx.fillRect(0,0,canvas.width,canvas.height);
    // Crack / domínio — linhas irregulares
    if(t%180<3){
      ctx.strokeStyle='rgba(139,92,246,0.15)'; ctx.lineWidth=1;
      for(let i=0;i<5;i++){
        ctx.beginPath();
        let cx=Math.random()*canvas.width, cy=Math.random()*canvas.height;
        ctx.moveTo(cx,cy);
        for(let j=0;j<8;j++){cx+=((Math.random()-.5)*80);cy+=((Math.random()-.5)*80);ctx.lineTo(cx,cy);}
        ctx.stroke();
      }
    }
    orbs.forEach(o=>{
      o.x+=Math.sin(t*.02+o.phase)*o.drift; o.y+=Math.cos(t*.015+o.phase)*o.drift;
      o.pulse=Math.sin(t*.04+o.phase)*.3+.7;
      const g=ctx.createRadialGradient(o.x,o.y,0,o.x,o.y,o.radius*o.pulse);
      g.addColorStop(0,`rgba(${o.cor},${o.opacity})`);
      g.addColorStop(.5,`rgba(${o.cor},${o.opacity*.4})`);
      g.addColorStop(1,'transparent');
      ctx.fillStyle=g; ctx.beginPath(); ctx.arc(o.x,o.y,o.radius*o.pulse,0,Math.PI*2); ctx.fill();
    });
    t++; jjkAnim=requestAnimationFrame(draw);
  }
  draw();
}
function novoOrbeJJK(c){const cores=['139,92,246','167,139,250','99,40,180','200,150,255'];return{x:Math.random()*c.width,y:Math.random()*c.height,radius:Math.random()*80+30,opacity:Math.random()*.12+.04,drift:Math.random()*.8+.2,phase:Math.random()*Math.PI*2,cor:cores[Math.floor(Math.random()*cores.length)],pulse:1};}
function pararJJK(){if(jjkAnim){cancelAnimationFrame(jjkAnim);jjkAnim=null;}limparCanvas();}

export { iniciarJJK as iniciar, pararJJK as parar };
