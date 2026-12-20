// jogo-jujutsukaisen.js — entrada da página jogos/jujutsukaisen.html: configuração do jogo + motor partilhado.

import DADOS from '../jogos/dados/jujutsukaisen.js';
import { iniciarMotor } from '../jogos/motor.js';
import { arrancarPagina } from './comum.js';

// O motor desenha a página primeiro; depois o cabeçalho, a sessão e o tema
iniciarMotor({
  id: 'jujutsukaisen',
  nome: 'Jujutsu Kaisen',
  subtitulo: 'Adivinha o feiticeiro ou maldição de hoje',
  tabela: 'game_state_jjk',
  sufixo: 'jjk',
  chaveLocal: 'anigma_jjk_save',
  pontosIniciais: 250,
  cores: {},
}, DADOS);
arrancarPagina();
