// jogos.js — configuração de cada jogo, numa só fonte (sem DOM: também a lê o vite.config.js).
// Cada entrada é a CFG passada ao motor.js; «pagina» e «capa» servem para os cartões e a página.

export const CAPAS = 'https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/Animes/';

export const JOGOS = {
  dragonball: {
    id: 'dragonball',
    nome: 'Dragon Ball',
    subtitulo: 'Adivinha o personagem secreto de hoje',
    tabela: 'game_state_db',
    sufixo: 'db',
    chaveLocal: 'anigma_dragonball_save',
    pontosIniciais: 300,
    cores: {},
    pagina: 'dragonball.html',
    capa: 'Dragon_Ball.webp',
  },
  jujutsukaisen: {
    id: 'jujutsukaisen',
    nome: 'Jujutsu Kaisen',
    subtitulo: 'Adivinha o feiticeiro ou maldição de hoje',
    tabela: 'game_state_jjk',
    sufixo: 'jjk',
    chaveLocal: 'anigma_jjk_save',
    pontosIniciais: 250,
    cores: {},
    pagina: 'jujutsukaisen.html',
    capa: 'Jujutsu_Kaisen.webp',
  },
  demonslayer: {
    id: 'demonslayer',
    nome: 'Demon Slayer',
    subtitulo: 'Adivinha o caçador ou demónio de hoje',
    tabela: 'game_state_ds',
    sufixo: 'ds',
    chaveLocal: 'anigma_demonslayer_save',
    pontosIniciais: 250,
    cores: {},
    pagina: 'demonslayer.html',
    capa: 'Demon_Slayer.webp',
  },
  naruto: {
    id: 'naruto',
    nome: 'Naruto',
    subtitulo: 'Adivinha o ninja de hoje',
    tabela: 'game_state_nar',
    sufixo: 'nar',
    chaveLocal: 'anigma_naruto_save',
    pontosIniciais: 250,
    cores: {},
    pagina: 'naruto.html',
    capa: 'Naruto.webp',
  },
};

// Página do jogo aberta já em modo treino (o motor.js lê o parâmetro)
export const enderecoTreino = (jogo) => `/jogos/${jogo.pagina}?modo=treino`;
export const pedeTreino = (search) => new URLSearchParams(search).get('modo') === 'treino';

export const EM_BREVE = [
  ['One Piece', 'One_Piece.webp'], ['JoJo', 'JoJos_Bizarre_Adventure.webp'],
  ['Hunter x Hunter', 'Hunter_x_Hunter.webp'], ['Attack on Titan', 'Attack_on_Titan.webp'],
  ['Chainsaw Man', 'Chainsaw_Man.webp'], ['Solo Leveling', 'Solo_Leveling.webp'],
  ['Sousou no Frieren', 'Sousou_no_Frieren.webp'], ['Fullmetal Alchemist', 'Fullmetal_Alchemist.webp'],
];
