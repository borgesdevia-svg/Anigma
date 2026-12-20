// temas/onepiece.js — efeito visual do tema (carregado a pedido pelo tema.js com import(), só quando o tema fica ativo)
import { STORAGE_URL, obterContainerAssets, obterCanvas, redimCanvas, limparCanvas } from '../tema-fx.js';

// ── ONE PIECE — Ondas do oceano (mantém o canvas de ondas) ──
function iniciarOnePiece() {
  iniciarOndas('onepiece');
  const assets = obterContainerAssets();
  assets.innerHTML = `<img src="${STORAGE_URL}luffyhat.png" class="theme-float-asset asset-left-bottom" alt="">`;
}
function pararOnePiece()   { pararCanvas(); }

// ── ONE PIECE — Ondas do grande oceano ───────────────────────
let opAnim = null;
function iniciarOndas(tipo) {
  const canvas = obterCanvas(); if (!canvas) return;
  canvas.style.display='block';
  const ctx = canvas.getContext('2d');
  redimCanvas(canvas);
  const isOP = tipo==='onepiece';
  const ondas=[
    {cor:isOP?'rgba(7,80,160,0.45)':'rgba(7,80,120,0.42)',amp:36,freq:.0045,vel:.0045,yBase:.56,phase:0},
    {cor:isOP?'rgba(14,120,200,0.32)':'rgba(14,120,160,0.30)',amp:28,freq:.0052,vel:.0058,yBase:.66,phase:Math.PI*.5},
    {cor:isOP?'rgba(56,189,255,0.22)':'rgba(56,189,248,0.20)',amp:20,freq:.0068,vel:.0065,yBase:.76,phase:Math.PI},
  ];
  let t=0;
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const bg=ctx.createLinearGradient(0,0,0,canvas.height);
    bg.addColorStop(0,isOP?'rgba(0,15,40,0.35)':'rgba(5,21,37,0.3)');
    bg.addColorStop(1,isOP?'rgba(0,10,30,0.75)':'rgba(5,21,37,0.7)');
    ctx.fillStyle=bg; ctx.fillRect(0,0,canvas.width,canvas.height);
    ondas.forEach(o=>{
      ctx.beginPath(); ctx.moveTo(0,canvas.height);
      for(let x=0;x<=canvas.width;x+=2){
        const by=canvas.height*o.yBase;
        ctx.lineTo(x,by+Math.sin(x*o.freq+t*o.vel*60+o.phase)*o.amp+Math.sin(x*o.freq*1.8+t*o.vel*45+o.phase*.7)*(o.amp*.5));
      }
      ctx.lineTo(canvas.width,canvas.height); ctx.closePath(); ctx.fillStyle=o.cor; ctx.fill();
    });
    t+=.35; opAnim=requestAnimationFrame(draw);
  }
  draw();
}
function pararCanvas(){if(opAnim){cancelAnimationFrame(opAnim);opAnim=null;}limparCanvas();}

export { iniciarOnePiece as iniciar, pararOnePiece as parar };
