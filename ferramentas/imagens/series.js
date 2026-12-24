// series.js — o que as fontes precisam de saber sobre cada anime, e os nomes alternativos.
// As personagens NÃO estão aqui: vêm sempre de js/jogos/dados/<jogo>.js.
// Um jogo sem entrada funciona na mesma: a série é o nome do jogo e a wiki é <nome>.fandom.com.
import { normalizar } from './nomes.js';

const SERIES = {
  dragonball: { titulos: ['Dragon Ball'], wiki: 'dragonball', api: 'dragonball' },
  jujutsukaisen: { titulos: ['Jujutsu Kaisen'], wiki: 'jujutsu-kaisen' },
  demonslayer: { titulos: ['Kimetsu no Yaiba', 'Demon Slayer'], wiki: 'kimetsu-no-yaiba', api: 'demonslayer' },
  naruto: { titulos: ['Naruto'], wiki: 'naruto' },
};

// A época atual do passe, para o separador «Passe»: título e nomes por onde procurar as personagens.
// Numa época nova muda-se aqui.
export const EPOCA = {
  serie: { titulos: ['Sword Art Online'] },
  personagens: {
    Kirito: ['Kirito', 'Kazuto Kirigaya'],
    Asuna: ['Asuna', 'Asuna Yuuki'],
    Alice: ['Alice', 'Alice Zuberg', 'Alice Synthesis Thirty'],
    Sinon: ['Sinon', 'Shino Asada'],
    Leafa: ['Leafa', 'Suguha Kirigaya'],
    Yuuki: ['Yuuki', 'Yuuki Konno'],
    Eugeo: ['Eugeo'],
    Silica: ['Silica', 'Keiko Ayano'],
    Lisbeth: ['Lisbeth', 'Rika Shinozaki'],
    Klein: ['Klein', 'Ryoutarou Tsuboi'],
    Yui: ['Yui'],
    Heathcliff: ['Heathcliff', 'Akihiko Kayaba'],
  },
};

export function serieDoJogo(id, nomeJogo) {
  if (Object.hasOwn(SERIES, id)) return SERIES[id];
  const wiki = nomeJogo
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return { titulos: [nomeJogo], wiki };
}

// «Dragon Ball Z», «Kimetsu no Yaiba: Mugen Ressha-hen»… O título tem de conter o da série.
export function eDaSerie(titulos, serie) {
  const alvos = serie.titulos.map((t) => ` ${normalizar(t)} `);
  return titulos.some((t) => t && alvos.some((a) => ` ${normalizar(t)} `.includes(a)));
}

// Nome no jogo → nomes nas fontes, do mais provável para o menos. O nome do jogo entra sempre: onde
// estiver escrito na lista ou, se não estiver, no fim. As diferenças de vogais longas (Yuuji/Yuji,
// Douma/Doma), acentos e ordem comparam-se sozinhas (nomes.js); só precisam de entrada se a API não
// encontrar o nome curto, como o Choso.
export const ALTERNATIVOS = {
  dragonball: {
    Goku: ['Goku', 'Son Goku'],
    Gohan: ['Gohan', 'Son Gohan'],
    Goten: ['Goten', 'Son Goten'],
    Krillin: ['Krillin', 'Kuririn'],
    Frieza: ['Frieza', 'Freeza', 'Freezer'],
    'Majin Buu': ['Majin Buu', 'Buu', 'Fat Buu', 'Good Buu', 'Innocent Buu'],
    'Android 18': ['Android 18', 'Artificial Human 18', 'Jinzouningen 18-gou', '18-gou'],
    'Android 17': ['Android 17', 'Artificial Human 17', 'Jinzouningen 17-gou', '17-gou'],
    'Android 16': ['Android 16', 'Artificial Human 16', 'Jinzouningen 16-gou', '16-gou'],
    'Android 19': ['Android 19', 'Artificial Human 19', 'Jinzouningen 19-gou', '19-gou'],
    Cell: ['Cell', 'Celula'],
    Tenshinhan: ['Tien Shinhan', 'Tenshinhan', 'Tien'],
    Chiaotzu: ['Chiaotzu', 'Chaozu', 'Jiaozi'],
    Ginyu: ['Captain Ginyu', 'Ginyu'],
    Vegito: ['Vegito', 'Vegetto', 'Vegerot'],
    Beerus: ['Beerus', 'Bills'],
    Pan: ['Pan', 'Son Pan'],
    Uub: ['Uub', 'Ubuu', 'Oob'],
    Puar: ['Puar', 'Pu-erh', "Pu'ar"],
    'Mestre Kame': ['Master Roshi', 'Muten Roshi', 'Kame Sennin'],
    Karin: ['Korin', 'Karin'],
    'Kami-sama': ['Kami', 'Kami-sama'],
    'Mr. Popo': ['Mr. Popo', 'Mister Popo', 'Popo'],
    Pilaf: ['Emperor Pilaf', 'Pilaf'],
    'Tao Pai Pai': ['Mercenary Tao', 'Tao Pai Pai'],
    'General Red': ['Commander Red', 'General Red', 'Red Soui', 'Red'],
    'Comandante Blue': ['General Blue', 'Blue Shougun', 'Blue'],
    'Piccolo Daimaoh': ['King Piccolo', 'Piccolo Daimaou', 'Demon King Piccolo'],
    'Rei Vegeta': ['King Vegeta', 'Vegeta Ou'],
    Bardock: ['Bardock', 'Burdock'],
    Nail: ['Nail', 'Neil'],
    'Rei Cold': ['King Cold', 'Cold Daiou', 'Cold'],
    'Dr. Gero': ['Dr. Gero', 'Doctor Gero', 'Android 20', 'Gero'],
    Babidi: ['Babidi', 'Bobbidi'],
    Dabura: ['Dabura', 'Darbura', 'Dabra'],
    'Supremo Kaioshin': ['Shin', 'Supreme Kai', 'Higashi no Kaioushin', 'East Supreme Kai', 'Kaio-shin del Este'],
    Baby: ['Baby', 'Bebi'],
    Shu: ['Shu', 'Shuu'],
    'Super 17': ['Super 17', 'Super Jinzouningen 17-gou', 'Super Android 17', 'Super 17-gou'],
    'Omega Shenron': ['Omega Shenron', 'Syn Shenron', 'Yi Xing Long', 'Super Yi Xing Long'],
    'Zeno Sama': ['Zeno', 'Zen-Oh', 'Omni-King', 'Grand Zeno'],
    Daishinkan: ['Grand Minister', 'Daishinkan', 'Grand Priest'],
    'Goku Black': ['Goku Black', 'Black Goku'],
    Toppo: ['Toppo', 'Top'],
    Cabba: ['Cabba', 'Cabbe', 'Kyabe'],
    'Gamma 1': ['Gamma 1', 'Gamma 1-gou'],
    'Gamma 2': ['Gamma 2', 'Gamma 2-gou'],
    'Dr. Hedo': ['Dr. Hedo', 'Doctor Hedo', 'Hedo'],
  },
  jujutsukaisen: {
    'Ryomen Sukuna': ['Ryomen Sukuna', 'Sukuna'],
    Mechamaru: ['Kokichi Muta', 'Mechamaru', 'Ultimate Mechamaru'],
    'Toji Fushiguro': ['Toji Fushiguro', 'Toji Zenin'],
    Choso: ['Choso', 'Chousou'],
    Kenjaku: ['Kenjaku', 'Pseudo-Geto', 'Fake Geto'],
    'Rika Orimoto': ['Rika Orimoto', 'Rika'],
  },
  demonslayer: {
    'Demónio da Mão': ['Hand Demon', 'Teoni', 'Te Oni'],
    Susamaru: ['Susamaru', 'Temari Demon'],
    Yahaba: ['Yahaba', 'Arrow Demon'],
    Kyogai: ['Kyogai', 'Drum Demon'],
    Doma: ['Doma', 'Douma'],
    Daki: ['Daki', 'Ume'],
    Kokushibo: ['Kokushibo', 'Michikatsu Tsugikuni'],
    Hinatsuru: ['Hinatsuru', 'Hinatsuru Uzui'],
    Makio: ['Makio', 'Makio Uzui'],
    Suma: ['Suma', 'Suma Uzui'],
  },
  naruto: {
    'Might Guy': ['Might Guy', 'Maito Gai', 'Gai Maito'],
    'Killer B': ['Killer Bee', 'Killer B'],
    'A (Quarto Raikage)': ['Fourth Raikage', 'Yondaime Raikage', 'Ei', 'A'],
    'Nagato (Pain)': ['Nagato', 'Pain', 'Nagato Uzumaki'],
    Yahiko: ['Yahiko', 'Pain'],
    'Obito Uchiha': ['Obito Uchiha', 'Tobi'],
    Onoki: ['Oonoki', 'Ohnoki', 'Onoki'],
    Karin: ['Karin', 'Karin Uzumaki'],
    Tsunade: ['Tsunade', 'Tsunade Senju'],
  },
};

export function nomesDaPersonagem(jogo, nome) {
  const doJogo = Object.hasOwn(ALTERNATIVOS, jogo) ? ALTERNATIVOS[jogo] : {};
  return [...new Set([...(Object.hasOwn(doJogo, nome) ? doJogo[nome] : []), nome])];
}
