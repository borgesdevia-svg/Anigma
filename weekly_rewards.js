// weekly_rewards.js — STUB seguro.
// O sistema de recompensas semanais do ranking nunca foi implementado (o ficheiro não existia
// e o Seasonpass.html dava 404). Estas funções não fazem nada, só existem para que quem as
// chama (ex.: os jogos, via window.weeklyRewards?.registarPontosSemana) não rebente.
// Quando o sistema existir, substitui este ficheiro.
(function () {
  const noop = async () => null;
  window.weeklyRewards = Object.freeze({
    ativo: false,
    registarPontosSemana: noop,   // (userId, pontos)
    verificarRecompensas: noop,   // (userId)
    reclamarRecompensas: noop,    // (userId)
    mostrarPremiosSemanasPendentes: () => {},
    obterRanking: async () => [],
  });
})();
