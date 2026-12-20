// jogo-dragonball.js — entrada da página jogos/dragonball.html: configuração do jogo + motor partilhado.

import DADOS from '../jogos/dados/dragonball.js';
import { iniciarMotor } from '../jogos/motor.js';
import { arrancarPagina } from './comum.js';

// O motor desenha a página primeiro; depois o cabeçalho, a sessão e o tema
iniciarMotor({
  id: 'dragonball',
  nome: 'Dragon Ball',
  subtitulo: 'Adivinha o personagem secreto de hoje',
  tabela: 'game_state_db',
  sufixo: 'db',
  chaveLocal: 'anigma_dragonball_save',
  pontosIniciais: 300,
  cores: {},
}, DADOS);
arrancarPagina();
