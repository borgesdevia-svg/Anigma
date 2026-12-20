// temas/dragonball.js — efeito visual do tema (carregado a pedido pelo tema.js com import(), só quando o tema fica ativo)
import { obterCanvas, redimCanvas, limparCanvas } from '../tema-fx.js';

// ── DRAGON BALL — Ki dourado / Super Saiyan ──────────────────
let dbAnim = null;
function iniciarDragonBall() {
  const canvas = obterCanvas(); if (!canvas) return;
  const ctx = canvas.getContext('2d');
  redimCanvas(canvas);
  const sparks = Array.from({length:40},()=>novaSparkDB(canvas));
  let t=0;
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const bg=ctx.createRadialGradient(canvas.width*.5,canvas.height*.5,0,canvas.width*.5,canvas.height*.5,canvas.width);
    bg.addColorStop(0,'rgba(20,10,0,0.6)'); bg.addColorStop(1,'rgba(5,2,0,0.75)');
    ctx.fillStyle=bg; ctx.fillRect(0,0,canvas.width,canvas.height);
    // Aura de ki — ondas concentricas
    for(let i=0;i<3;i++){
      const r=100+i*80+(Math.sin(t*.05+i)*30);
      const g=ctx.createRadialGradient(canvas.width*.5,canvas.height*.7,0,canvas.width*.5,canvas.height*.7,r);
      g.addColorStop(0,'transparent');
      g.addColorStop(.7,`rgba(255,200,0,${0.04-i*.01})`);
      g.addColorStop(1,'transparent');
      ctx.fillStyle=g; ctx.fillRect(0,0,canvas.width,canvas.height);
    }
    // Sparks de ki
    sparks.forEach(s=>{
      s.x+=s.vx; s.y+=s.vy; s.life-=.02;
      if(s.life<=0){Object.assign(s,novaSparkDB(canvas));}
      ctx.save(); ctx.globalAlpha=s.life;
      ctx.fillStyle=Math.random()>.7?'rgba(255,255,150,1)':'rgba(255,180,0,1)';
      ctx.beginPath(); ctx.arc(s.x,s.y,s.size,0,Math.PI*2); ctx.fill();
      ctx.restore();
    });
    ctx.globalAlpha=1; t++; dbAnim=requestAnimationFrame(draw);
  }
  draw();
}
function novaSparkDB(c){return{x:c.width*(.3+Math.random()*.4),y:c.height*(.5+Math.random()*.5),size:Math.random()*2+.5,vx:(Math.random()-.5)*2,vy:-(Math.random()*2+.5),life:Math.random()*.8+.2};}
function pararDragonBall(){if(dbAnim){cancelAnimationFrame(dbAnim);dbAnim=null;}limparCanvas();}

export { iniciarDragonBall as iniciar, pararDragonBall as parar };
