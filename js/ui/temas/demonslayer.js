// temas/demonslayer.js — efeito visual do tema (carregado a pedido pelo tema.js com import(), só quando o tema fica ativo)
import { obterCanvas, redimCanvas, limparCanvas } from '../tema-fx.js';

// ── DEMON SLAYER — Respiração da Água / Flores de ameixa ────
let dsAnim = null;
function iniciarDemonSlayer() {
  const canvas = obterCanvas(); if (!canvas) return;
  const ctx = canvas.getContext('2d');
  redimCanvas(canvas);
  const linhas = Array.from({length:8},()=>novaLinhaAgua(canvas));
  const flores = Array.from({length:25},()=>novaFlorDS(canvas));
  let t=0;
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const bg=ctx.createLinearGradient(0,0,canvas.width,canvas.height);
    bg.addColorStop(0,'rgba(5,0,12,0.6)'); bg.addColorStop(1,'rgba(15,0,5,0.7)');
    ctx.fillStyle=bg; ctx.fillRect(0,0,canvas.width,canvas.height);
    // Linhas de respiração da água
    linhas.forEach(l=>{
      l.phase+=l.speed;
      ctx.beginPath();
      for(let x=0;x<=canvas.width;x+=4){
        const y=l.y+Math.sin((x*l.freq)+l.phase)*l.amp;
        x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
      }
      ctx.strokeStyle=`rgba(${l.cor},${l.opacity+Math.sin(t*.05)*.05})`; ctx.lineWidth=l.width; ctx.stroke();
    });
    // Flores
    flores.forEach(f=>{
      f.x+=f.vx; f.y+=f.vy+Math.sin(t*.02+f.x*.01)*.2; f.rot+=f.rotV;
      if(f.y>canvas.height+10){Object.assign(f,novaFlorDS(canvas));}
      ctx.save(); ctx.translate(f.x,f.y); ctx.rotate(f.rot); ctx.globalAlpha=f.opacity;
      ctx.fillStyle=f.cor; ctx.beginPath(); ctx.arc(0,0,f.size,0,Math.PI*2); ctx.fill();
      ctx.restore();
    });
    ctx.globalAlpha=1; t++; dsAnim=requestAnimationFrame(draw);
  }
  draw();
}
function novaLinhaAgua(c){const cores=['100,180,255','180,220,255','200,240,255'];return{y:Math.random()*c.height,freq:Math.random()*.01+.005,amp:Math.random()*40+20,phase:Math.random()*Math.PI*2,speed:Math.random()*.04+.02,opacity:Math.random()*.12+.03,width:Math.random()*1.5+.5,cor:cores[Math.floor(Math.random()*cores.length)]};}
function novaFlorDS(c){return{x:Math.random()*c.width,y:-10,size:Math.random()*3+1,vx:(Math.random()-.5)*.4,vy:Math.random()*.6+.2,rot:Math.random()*Math.PI*2,rotV:(Math.random()-.5)*.05,opacity:Math.random()*.4+.1,cor:Math.random()>.5?'rgba(255,100,120,1)':'rgba(220,80,100,1)'};}
function pararDemonSlayer(){if(dsAnim){cancelAnimationFrame(dsAnim);dsAnim=null;}limparCanvas();}

export { iniciarDemonSlayer as iniciar, pararDemonSlayer as parar };
