// nomes.js — comparar nomes de personagens escritos de maneiras diferentes (sem rede nem ficheiros).
// As fontes não escrevem os nomes da mesma forma: «Itadori, Yuuji», «Yuji Itadori», «Yūji Itadori».

// Minúsculas, sem acentos nem pontuação, e com as vogais longas do japonês reduzidas (uu → u, ou → o)
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/uu/g, 'u')
    .replace(/oo|ou/g, 'o')
    .replace(/oh\b/g, 'o')
    .trim();
}

export const palavras = (texto) => normalizar(texto).split(' ').filter(Boolean);

// A mesma pessoa, seja qual for a ordem dos nomes ou a separação («Chi-Chi» e «Chichi»)
export function mesmoNome(a, b) {
  const pa = palavras(a);
  const pb = palavras(b);
  if (!pa.length || !pb.length) return false;
  return [...pa].sort().join(' ') === [...pb].sort().join(' ') || pa.join('') === pb.join('');
}

// Quantas palavras tem o nome mais longo da lista que está inteiro em «texto» (0 = nenhum)
function maiorContido(texto, nomes) {
  const conjunto = new Set(palavras(texto));
  let maior = 0;
  for (const nome of nomes) {
    const p = palavras(nome);
    if (p.length > maior && p.every((x) => conjunto.has(x))) maior = p.length;
  }
  return maior;
}

// 2 = é esta personagem; 1 = o nome dela está dentro do candidato («Future Trunks»); 0 = não é.
// candidatos[0] é o nome principal na fonte; «outros» são os nomes das outras personagens do jogo,
// para «Cell» não trazer «Cell Max» nem «Goku» trazer «Goku Black».
export function classificarNome(candidatos, nomes, outros = []) {
  const [principal] = candidatos;
  if (nomes.some((n) => mesmoNome(principal, n))) return 2;
  if (outros.some((lista) => lista.some((n) => mesmoNome(principal, n)))) return 0;
  if (candidatos.some((c) => nomes.some((n) => mesmoNome(c, n)))) return 2;
  const meu = maiorContido(principal, nomes);
  return meu > 0 && outros.every((lista) => maiorContido(principal, lista) <= meu) ? 1 : 0;
}

// Fica só com os melhores: se houver nomes iguais, os parecidos saem
export function melhoresPorNome(lista, nomesDe, nomes, outros) {
  const notas = lista.map((item) => ({ item, nota: classificarNome(nomesDe(item), nomes, outros) }));
  const maior = Math.max(0, ...notas.map((n) => n.nota));
  return maior ? notas.filter((n) => n.nota === maior).map((n) => n.item) : [];
}
