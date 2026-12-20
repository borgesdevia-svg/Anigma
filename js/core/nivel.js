// nivel.js — fórmula de nível (fonte única no cliente; sem efeitos, testada em tests/nivel.test.js).
// Nível L começa em 250·L·(L-1) pontos. Tem de bater com public.anigma_nivel (01_seguranca.sql).

export function anigmaNivel(pontos) {
  const p = Number(pontos) || 0;
  if (p <= 0) return 1;
  return Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * p) / 250)) / 2));
}

export function anigmaNivelInfo(pontos) {
  const p = Math.max(0, Number(pontos) || 0);
  const nivel = anigmaNivel(p);
  const base = 250 * nivel * (nivel - 1);
  const prox = 250 * (nivel + 1) * nivel;
  const xpNecessario = Math.max(1, prox - base);
  const xpAtual = Math.max(0, p - base);
  return { nivel, base, prox, xpAtual, xpNecessario, pct: Math.min(100, (xpAtual / xpNecessario) * 100) };
}
