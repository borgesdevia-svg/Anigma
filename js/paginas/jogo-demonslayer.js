// jogo-demonslayer.js — entrada da página jogos/demonslayer.html: configuração do jogo + motor partilhado.

import DADOS from '../jogos/dados/demonslayer.js';
import { iniciarMotor } from '../jogos/motor.js';
import { arrancarPagina } from './comum.js';

// O motor desenha a página primeiro; depois o cabeçalho, a sessão e o tema
iniciarMotor({
  id: 'demonslayer',
  nome: 'Demon Slayer',
  subtitulo: 'Adivinha o caçador ou demónio de hoje',
  tabela: 'game_state_ds',
  sufixo: 'ds',
  chaveLocal: 'anigma_demonslayer_save',
  pontosIniciais: 250,
  cores: {},
}, DADOS);
arrancarPagina();
