// js/jogos/dados/demonslayer.js — personagens e arcos do jogo Demon Slayer / Kimetsu no Yaiba (usado por motor.js)
//
// raca: 'Humano' ou 'Demónio' (Nezuko conta como demónio, que é o que é durante quase toda a história).
// primeiroArco: arco do anime/mangá em que a personagem aparece pela primeira vez (flashbacks incluídos).
// estado: estado no fim do mangá.
// altura: em cm. As alturas sem comentário vêm do fanbook oficial; as marcadas com «aprox.»
// não têm valor oficial conhecido e são uma estimativa a partir do aspeto na obra.

export default {
  personagens: [
    // ── Caçadores de Demónios ──
    { nome: 'Tanjiro Kamado',      genero: 'Masculino', raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 165,   primeiroArco: 1,  estado: 'Vivo'  },
    { nome: 'Zenitsu Agatsuma',    genero: 'Masculino', raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 164.5, primeiroArco: 1,  estado: 'Vivo'  },
    { nome: 'Inosuke Hashibira',   genero: 'Masculino', raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 164,   primeiroArco: 3,  estado: 'Vivo'  },
    { nome: 'Kanao Tsuyuri',       genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 156,   primeiroArco: 1,  estado: 'Viva'  },
    { nome: 'Genya Shinazugawa',   genero: 'Masculino', raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 180,   primeiroArco: 1,  estado: 'Morto' },
    { nome: 'Sakonji Urokodaki',   genero: 'Masculino', raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 170,   primeiroArco: 1,  estado: 'Vivo'  }, // aprox.
    { nome: 'Sabito',              genero: 'Masculino', raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 162,   primeiroArco: 1,  estado: 'Morto' }, // aprox.
    { nome: 'Makomo',              genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 150,   primeiroArco: 1,  estado: 'Morta' }, // aprox.
    { nome: 'Murata',              genero: 'Masculino', raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 170,   primeiroArco: 4,  estado: 'Vivo'  }, // aprox.
    { nome: 'Aoi Kanzaki',         genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 152,   primeiroArco: 5,  estado: 'Viva'  }, // aprox.
    { nome: 'Yoriichi Tsugikuni',  genero: 'Masculino', raca: 'Humano',  afiliacao: 'Caçadores de Demónios', altura: 180,   primeiroArco: 8,  estado: 'Morto' }, // aprox.

    // ── Hashira ──
    { nome: 'Giyu Tomioka',        genero: 'Masculino', raca: 'Humano',  afiliacao: 'Hashira', altura: 176, primeiroArco: 1, estado: 'Vivo'  },
    { nome: 'Shinobu Kocho',       genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Hashira', altura: 151, primeiroArco: 4, estado: 'Morta' },
    { nome: 'Kyojuro Rengoku',     genero: 'Masculino', raca: 'Humano',  afiliacao: 'Hashira', altura: 177, primeiroArco: 5, estado: 'Morto' },
    { nome: 'Tengen Uzui',         genero: 'Masculino', raca: 'Humano',  afiliacao: 'Hashira', altura: 198, primeiroArco: 5, estado: 'Vivo'  },
    { nome: 'Mitsuri Kanroji',     genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Hashira', altura: 167, primeiroArco: 5, estado: 'Morta' },
    { nome: 'Muichiro Tokito',     genero: 'Masculino', raca: 'Humano',  afiliacao: 'Hashira', altura: 160, primeiroArco: 5, estado: 'Morto' },
    { nome: 'Gyomei Himejima',     genero: 'Masculino', raca: 'Humano',  afiliacao: 'Hashira', altura: 220, primeiroArco: 5, estado: 'Morto' },
    { nome: 'Sanemi Shinazugawa',  genero: 'Masculino', raca: 'Humano',  afiliacao: 'Hashira', altura: 179, primeiroArco: 5, estado: 'Vivo'  },
    { nome: 'Obanai Iguro',        genero: 'Masculino', raca: 'Humano',  afiliacao: 'Hashira', altura: 162, primeiroArco: 5, estado: 'Morto' },
    { nome: 'Kanae Kocho',         genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Hashira', altura: 160, primeiroArco: 5, estado: 'Morta' }, // aprox.

    // ── Família Kamado, Ubuyashiki, Uzui e ferreiros ──
    { nome: 'Nezuko Kamado',       genero: 'Feminino',  raca: 'Demónio', afiliacao: 'Família Kamado',     altura: 153, primeiroArco: 1, estado: 'Viva'  },
    { nome: 'Tanjuro Kamado',      genero: 'Masculino', raca: 'Humano',  afiliacao: 'Família Kamado',     altura: 170, primeiroArco: 1, estado: 'Morto' }, // aprox.
    { nome: 'Kagaya Ubuyashiki',   genero: 'Masculino', raca: 'Humano',  afiliacao: 'Família Ubuyashiki', altura: 170, primeiroArco: 5, estado: 'Morto' }, // aprox.
    { nome: 'Hinatsuru',           genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Família Uzui',       altura: 160, primeiroArco: 7, estado: 'Viva'  }, // aprox.
    { nome: 'Makio',               genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Família Uzui',       altura: 160, primeiroArco: 7, estado: 'Viva'  }, // aprox.
    { nome: 'Suma',                genero: 'Feminino',  raca: 'Humano',  afiliacao: 'Família Uzui',       altura: 155, primeiroArco: 7, estado: 'Viva'  }, // aprox.
    { nome: 'Hotaru Haganezuka',   genero: 'Masculino', raca: 'Humano',  afiliacao: 'Ferreiros',          altura: 175, primeiroArco: 1, estado: 'Vivo'  }, // aprox.
    { nome: 'Kotetsu',             genero: 'Masculino', raca: 'Humano',  afiliacao: 'Ferreiros',          altura: 140, primeiroArco: 8, estado: 'Vivo'  }, // aprox.

    // ── Demónios aliados ──
    { nome: 'Tamayo',              genero: 'Feminino',  raca: 'Demónio', afiliacao: 'Aliados de Tamayo', altura: 156, primeiroArco: 2, estado: 'Morta' }, // aprox.
    { nome: 'Yushiro',             genero: 'Masculino', raca: 'Demónio', afiliacao: 'Aliados de Tamayo', altura: 155, primeiroArco: 2, estado: 'Vivo'  }, // aprox.

    // ── Muzan e demónios sem posto ──
    { nome: 'Muzan Kibutsuji',     genero: 'Masculino', raca: 'Demónio', afiliacao: 'Demónios de Muzan', altura: 179, primeiroArco: 2, estado: 'Morto' },
    { nome: 'Demónio da Mão',      genero: 'Masculino', raca: 'Demónio', afiliacao: 'Demónios de Muzan', altura: 300, primeiroArco: 1, estado: 'Morto' }, // aprox.
    { nome: 'Susamaru',            genero: 'Feminino',  raca: 'Demónio', afiliacao: 'Demónios de Muzan', altura: 160, primeiroArco: 2, estado: 'Morta' }, // aprox.
    { nome: 'Yahaba',              genero: 'Masculino', raca: 'Demónio', afiliacao: 'Demónios de Muzan', altura: 175, primeiroArco: 2, estado: 'Morto' }, // aprox.
    { nome: 'Kyogai',              genero: 'Masculino', raca: 'Demónio', afiliacao: 'Demónios de Muzan', altura: 200, primeiroArco: 3, estado: 'Morto' }, // aprox.

    // ── Doze Kizuki ──
    { nome: 'Rui',                 genero: 'Masculino', raca: 'Demónio', afiliacao: 'Lua Inferior', altura: 135, primeiroArco: 4,  estado: 'Morto' }, // aprox.
    { nome: 'Enmu',                genero: 'Masculino', raca: 'Demónio', afiliacao: 'Lua Inferior', altura: 175, primeiroArco: 5,  estado: 'Morto' }, // aprox.
    { nome: 'Akaza',               genero: 'Masculino', raca: 'Demónio', afiliacao: 'Lua Superior', altura: 173, primeiroArco: 6,  estado: 'Morto' },
    { nome: 'Daki',                genero: 'Feminino',  raca: 'Demónio', afiliacao: 'Lua Superior', altura: 168, primeiroArco: 7,  estado: 'Morta' }, // aprox.
    { nome: 'Gyutaro',             genero: 'Masculino', raca: 'Demónio', afiliacao: 'Lua Superior', altura: 180, primeiroArco: 7,  estado: 'Morto' }, // aprox.
    { nome: 'Doma',                genero: 'Masculino', raca: 'Demónio', afiliacao: 'Lua Superior', altura: 187, primeiroArco: 8,  estado: 'Morto' },
    { nome: 'Kokushibo',           genero: 'Masculino', raca: 'Demónio', afiliacao: 'Lua Superior', altura: 190, primeiroArco: 8,  estado: 'Morto' },
    { nome: 'Hantengu',            genero: 'Masculino', raca: 'Demónio', afiliacao: 'Lua Superior', altura: 110, primeiroArco: 8,  estado: 'Morto' }, // aprox.
    { nome: 'Gyokko',              genero: 'Masculino', raca: 'Demónio', afiliacao: 'Lua Superior', altura: 170, primeiroArco: 8,  estado: 'Morto' }, // aprox.
    { nome: 'Nakime',              genero: 'Feminino',  raca: 'Demónio', afiliacao: 'Lua Superior', altura: 165, primeiroArco: 5,  estado: 'Morta' }, // aprox.
    { nome: 'Kaigaku',             genero: 'Masculino', raca: 'Demónio', afiliacao: 'Lua Superior', altura: 170, primeiroArco: 10, estado: 'Morto' }, // aprox.
  ],
  arcos: {
    1: 'Seleção Final', 2: 'Asakusa', 3: 'Mansão Tsuzumi', 4: 'Monte Natagumo',
    5: 'Julgamento dos Hashira', 6: 'Comboio Infinito', 7: 'Distrito do Entretenimento',
    8: 'Aldeia dos Ferreiros', 9: 'Treino dos Hashira', 10: 'Castelo Infinito',
  },
};
