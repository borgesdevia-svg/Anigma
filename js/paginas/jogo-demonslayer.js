// jogo-demonslayer.js — entrada da página jogos/demonslayer.html: dados do jogo + motor partilhado.

import DADOS from '../jogos/dados/demonslayer.js';
import { JOGOS } from '../jogos/jogos.js';
import { iniciarMotor } from '../jogos/motor.js';
import { arrancarPagina } from './comum.js';

// Primeiro o motor (a página já vem no HTML); depois o cabeçalho, a sessão e o tema
iniciarMotor(JOGOS.demonslayer, DADOS);
arrancarPagina();
