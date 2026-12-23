// js/jogos/dados/naruto.js — personagens e arcos do jogo Naruto (Naruto e Naruto Shippuden, sem Boruto; usado por motor.js)
//
// raca: linhagem de sangue (Uchiha, Hyuga, Uzumaki, Senju, Otsutsuki) ou 'Humano' para todos os outros.
// Só com 'Humano' a pista não ajudava: quase toda a gente o é. O Naruto e a Karin contam como Uzumaki.
// afiliacao: o grupo a que se associa a personagem na história. Em Konoha, quem é de uma das quatro
// equipas principais leva a equipa; os outros levam a aldeia. O trio do Sasuke é a «Equipa Taka».
// altura: em cm, dos livros oficiais, pela ficha da Narutopedia. É a de Shippuden; quem só tem a da
// primeira série leva essa.
// primeiroArco: arco do episódio do anime em que aparece pela primeira vez (flashbacks e aparições
// rápidas incluídos). Os arcos só do anime não contam: quem se estreia num deles leva o arco seguinte.
// estado: estado no fim de Shippuden (o que acontece em Boruto não conta).

export default {
  personagens: [
    // ── Equipa 7 ──
    { nome: 'Naruto Uzumaki',       genero: 'Masculino', raca: 'Uzumaki', afiliacao: 'Equipa 7', altura: 166,   primeiroArco: 1, estado: 'Vivo' },
    { nome: 'Sasuke Uchiha',        genero: 'Masculino', raca: 'Uchiha',  afiliacao: 'Equipa 7', altura: 168,   primeiroArco: 1, estado: 'Vivo' },
    { nome: 'Sakura Haruno',        genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Equipa 7', altura: 161,   primeiroArco: 1, estado: 'Viva' },
    { nome: 'Kakashi Hatake',       genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa 7', altura: 181,   primeiroArco: 1, estado: 'Vivo' },
    { nome: 'Sai',                  genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa 7', altura: 172.1, primeiroArco: 6, estado: 'Vivo' },
    { nome: 'Yamato',               genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa 7', altura: 178,   primeiroArco: 7, estado: 'Vivo' },

    // ── Equipa 8 ──
    { nome: 'Hinata Hyuga',         genero: 'Feminino',  raca: 'Hyuga',   afiliacao: 'Equipa 8', altura: 160,   primeiroArco: 1, estado: 'Viva' },
    { nome: 'Kiba Inuzuka',         genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa 8', altura: 169.1, primeiroArco: 1, estado: 'Vivo' },
    { nome: 'Shino Aburame',        genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa 8', altura: 175.1, primeiroArco: 1, estado: 'Vivo' },
    { nome: 'Kurenai Yuhi',         genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Equipa 8', altura: 169.1, primeiroArco: 1, estado: 'Viva' },

    // ── Equipa 10 ──
    { nome: 'Shikamaru Nara',       genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa 10', altura: 170,   primeiroArco: 1, estado: 'Vivo'  },
    { nome: 'Ino Yamanaka',         genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Equipa 10', altura: 162.2, primeiroArco: 1, estado: 'Viva'  },
    { nome: 'Choji Akimichi',       genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa 10', altura: 172.3, primeiroArco: 1, estado: 'Vivo'  },
    { nome: 'Asuma Sarutobi',       genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa 10', altura: 190.8, primeiroArco: 1, estado: 'Morto' },

    // ── Equipa Guy ──
    { nome: 'Might Guy',            genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa Guy', altura: 184,   primeiroArco: 2, estado: 'Vivo'  },
    { nome: 'Rock Lee',             genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa Guy', altura: 172,   primeiroArco: 2, estado: 'Vivo'  },
    { nome: 'Neji Hyuga',           genero: 'Masculino', raca: 'Hyuga',   afiliacao: 'Equipa Guy', altura: 172.1, primeiroArco: 2, estado: 'Morto' },
    { nome: 'Tenten',               genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Equipa Guy', altura: 164,   primeiroArco: 2, estado: 'Viva'  },

    // ── Outros ninjas de Konoha ──
    { nome: 'Iruka Umino',          genero: 'Masculino', raca: 'Humano',  afiliacao: 'Konohagakure', altura: 178,   primeiroArco: 1,  estado: 'Vivo'  },
    { nome: 'Mizuki',               genero: 'Masculino', raca: 'Humano',  afiliacao: 'Konohagakure', altura: 179.4, primeiroArco: 1,  estado: 'Vivo'  },
    { nome: 'Konohamaru Sarutobi',  genero: 'Masculino', raca: 'Humano',  afiliacao: 'Konohagakure', altura: 141.1, primeiroArco: 1,  estado: 'Vivo'  },
    { nome: 'Hiruzen Sarutobi',     genero: 'Masculino', raca: 'Humano',  afiliacao: 'Konohagakure', altura: 163.1, primeiroArco: 1,  estado: 'Morto' },
    { nome: 'Minato Namikaze',      genero: 'Masculino', raca: 'Humano',  afiliacao: 'Konohagakure', altura: 179.2, primeiroArco: 1,  estado: 'Morto' },
    { nome: 'Kushina Uzumaki',      genero: 'Feminino',  raca: 'Uzumaki', afiliacao: 'Konohagakure', altura: 165,   primeiroArco: 10, estado: 'Morta' },
    { nome: 'Hashirama Senju',      genero: 'Masculino', raca: 'Senju',   afiliacao: 'Konohagakure', altura: 185.1, primeiroArco: 3,  estado: 'Morto' },
    { nome: 'Tobirama Senju',       genero: 'Masculino', raca: 'Senju',   afiliacao: 'Konohagakure', altura: 182.3, primeiroArco: 3,  estado: 'Morto' },
    { nome: 'Tsunade',              genero: 'Feminino',  raca: 'Senju',   afiliacao: 'Konohagakure', altura: 163.1, primeiroArco: 4,  estado: 'Viva'  },
    { nome: 'Jiraiya',              genero: 'Masculino', raca: 'Humano',  afiliacao: 'Konohagakure', altura: 191.2, primeiroArco: 2,  estado: 'Morto' },
    { nome: 'Shizune',              genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Konohagakure', altura: 168,   primeiroArco: 4,  estado: 'Viva'  },
    { nome: 'Anko Mitarashi',       genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Konohagakure', altura: 167,   primeiroArco: 2,  estado: 'Viva'  },
    { nome: 'Danzo Shimura',        genero: 'Masculino', raca: 'Humano',  afiliacao: 'Konohagakure', altura: 170,   primeiroArco: 6,  estado: 'Morto' },
    { nome: 'Rin Nohara',           genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Konohagakure', altura: 143,   primeiroArco: 9,  estado: 'Morta' },
    { nome: 'Hiashi Hyuga',         genero: 'Masculino', raca: 'Hyuga',   afiliacao: 'Konohagakure', altura: 176.5, primeiroArco: 2,  estado: 'Vivo'  },
    { nome: 'Hanabi Hyuga',         genero: 'Feminino',  raca: 'Hyuga',   afiliacao: 'Konohagakure', altura: 132.4, primeiroArco: 2,  estado: 'Viva'  },
    { nome: 'Shisui Uchiha',        genero: 'Masculino', raca: 'Uchiha',  afiliacao: 'Konohagakure', altura: 180,   primeiroArco: 13, estado: 'Morto' },
    { nome: 'Madara Uchiha',        genero: 'Masculino', raca: 'Uchiha',  afiliacao: 'Konohagakure', altura: 179,   primeiroArco: 10, estado: 'Morto' },

    // ── Areia, Névoa, Nuvem e Rocha ──
    { nome: 'Gaara',                genero: 'Masculino', raca: 'Humano',  afiliacao: 'Sunagakure', altura: 166.1, primeiroArco: 2,  estado: 'Vivo'  },
    { nome: 'Temari',               genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Sunagakure', altura: 165,   primeiroArco: 2,  estado: 'Viva'  },
    { nome: 'Kankuro',              genero: 'Masculino', raca: 'Humano',  afiliacao: 'Sunagakure', altura: 175,   primeiroArco: 2,  estado: 'Vivo'  },
    { nome: 'Baki',                 genero: 'Masculino', raca: 'Humano',  afiliacao: 'Sunagakure', altura: 188.2, primeiroArco: 2,  estado: 'Vivo'  },
    { nome: 'Chiyo',                genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Sunagakure', altura: 149.1, primeiroArco: 6,  estado: 'Morta' },
    { nome: 'Zabuza Momochi',       genero: 'Masculino', raca: 'Humano',  afiliacao: 'Kirigakure', altura: 183,   primeiroArco: 1,  estado: 'Morto' },
    { nome: 'Haku',                 genero: 'Masculino', raca: 'Humano',  afiliacao: 'Kirigakure', altura: 155.9, primeiroArco: 1,  estado: 'Morto' },
    { nome: 'Mei Terumi',           genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Kirigakure', altura: 174,   primeiroArco: 13, estado: 'Viva'  },
    { nome: 'Chojuro',              genero: 'Masculino', raca: 'Humano',  afiliacao: 'Kirigakure', altura: 163.6, primeiroArco: 13, estado: 'Vivo'  },
    { nome: 'Killer B',             genero: 'Masculino', raca: 'Humano',  afiliacao: 'Kumogakure', altura: 192,   primeiroArco: 11, estado: 'Vivo'  },
    { nome: 'A (Quarto Raikage)',   genero: 'Masculino', raca: 'Humano',  afiliacao: 'Kumogakure', altura: 198.2, primeiroArco: 12, estado: 'Vivo'  },
    { nome: 'Darui',                genero: 'Masculino', raca: 'Humano',  afiliacao: 'Kumogakure', altura: 176.5, primeiroArco: 13, estado: 'Vivo'  },
    { nome: 'Onoki',                genero: 'Masculino', raca: 'Humano',  afiliacao: 'Iwagakure',  altura: 130,   primeiroArco: 13, estado: 'Vivo'  },
    { nome: 'Kurotsuchi',           genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Iwagakure',  altura: 163.6, primeiroArco: 13, estado: 'Viva'  },

    // ── Som e Equipa Taka ──
    { nome: 'Orochimaru',           genero: 'Masculino', raca: 'Humano',  afiliacao: 'Otogakure',   altura: 172,   primeiroArco: 2, estado: 'Vivo'  },
    { nome: 'Kabuto Yakushi',       genero: 'Masculino', raca: 'Humano',  afiliacao: 'Otogakure',   altura: 177,   primeiroArco: 2, estado: 'Vivo'  },
    { nome: 'Kimimaro',             genero: 'Masculino', raca: 'Humano',  afiliacao: 'Otogakure',   altura: 166.1, primeiroArco: 5, estado: 'Morto' },
    { nome: 'Tayuya',               genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Otogakure',   altura: 148.2, primeiroArco: 3, estado: 'Morta' },
    { nome: 'Jirobo',               genero: 'Masculino', raca: 'Humano',  afiliacao: 'Otogakure',   altura: 181.3, primeiroArco: 3, estado: 'Morto' },
    { nome: 'Kidomaru',             genero: 'Masculino', raca: 'Humano',  afiliacao: 'Otogakure',   altura: 159.2, primeiroArco: 3, estado: 'Morto' },
    { nome: 'Suigetsu Hozuki',      genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa Taka', altura: 177.4, primeiroArco: 9, estado: 'Vivo'  },
    { nome: 'Karin',                genero: 'Feminino',  raca: 'Uzumaki', afiliacao: 'Equipa Taka', altura: 162.6, primeiroArco: 9, estado: 'Viva'  },
    { nome: 'Jugo',                 genero: 'Masculino', raca: 'Humano',  afiliacao: 'Equipa Taka', altura: 202.1, primeiroArco: 9, estado: 'Vivo'  },

    // ── Akatsuki ──
    { nome: 'Itachi Uchiha',        genero: 'Masculino', raca: 'Uchiha',  afiliacao: 'Akatsuki', altura: 178,   primeiroArco: 3,  estado: 'Morto' },
    { nome: 'Kisame Hoshigaki',     genero: 'Masculino', raca: 'Humano',  afiliacao: 'Akatsuki', altura: 195,   primeiroArco: 3,  estado: 'Morto' },
    { nome: 'Deidara',              genero: 'Masculino', raca: 'Humano',  afiliacao: 'Akatsuki', altura: 166,   primeiroArco: 6,  estado: 'Morto' },
    { nome: 'Sasori',               genero: 'Masculino', raca: 'Humano',  afiliacao: 'Akatsuki', altura: 164.1, primeiroArco: 6,  estado: 'Morto' },
    { nome: 'Hidan',                genero: 'Masculino', raca: 'Humano',  afiliacao: 'Akatsuki', altura: 177.1, primeiroArco: 8,  estado: 'Vivo'  }, // imortal: ficou enterrado, mas não morreu
    { nome: 'Kakuzu',               genero: 'Masculino', raca: 'Humano',  afiliacao: 'Akatsuki', altura: 185,   primeiroArco: 8,  estado: 'Morto' },
    { nome: 'Konan',                genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Akatsuki', altura: 169.4, primeiroArco: 9,  estado: 'Morta' },
    { nome: 'Nagato (Pain)',        genero: 'Masculino', raca: 'Uzumaki', afiliacao: 'Akatsuki', altura: 175.5, primeiroArco: 10, estado: 'Morto' },
    { nome: 'Yahiko',               genero: 'Masculino', raca: 'Humano',  afiliacao: 'Akatsuki', altura: 176.5, primeiroArco: 10, estado: 'Morto' },
    { nome: 'Obito Uchiha',         genero: 'Masculino', raca: 'Uchiha',  afiliacao: 'Akatsuki', altura: 182,   primeiroArco: 6,  estado: 'Morto' }, // estreia como Tobi

    // ── Antiguidade ──
    { nome: 'Hagoromo Otsutsuki',   genero: 'Masculino', raca: 'Otsutsuki', afiliacao: 'Clã Otsutsuki', altura: 186, primeiroArco: 14, estado: 'Morto' },
  ],
  arcos: {
    1: 'País das Ondas', 2: 'Exames Chunin', 3: 'Invasão de Konoha', 4: 'Procura por Tsunade',
    5: 'Resgate de Sasuke', 6: 'Resgate do Kazekage', 7: 'Ponte Tenchi', 8: 'Caça à Akatsuki',
    9: 'Perseguição a Itachi', 10: 'História de Jiraiya', 11: 'Combate entre Irmãos',
    12: 'Ataque de Pain', 13: 'Cimeira dos Cinco Kage', 14: 'Quarta Guerra Ninja',
  },
};
