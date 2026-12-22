-- 10_loja_novidades.sql — produtos novos na loja (só linhas do catálogo; nenhuma função muda).
-- Aplica-o depois do 07. A loja do site mostra-os sozinha (js/paginas/loja.js), no máximo 1 hora depois.
-- Correr outra vez não desfaz alterações de preço (on conflict do nothing).
--
-- Tirar um produto da loja:  update public.catalogo_loja set ativo = false where item = 'caixa_nome_3';

begin;

insert into public.catalogo_loja
select * from jsonb_populate_recordset(null::public.catalogo_loja, $loja$[
{"item": "caixa_nome_2", "tipo": "caixa_nome", "preco": 1800, "titulo": "Caixa de Estilo Rara", "descricao": "Sem estilos comuns: sai sempre um Raro ou melhor.", "dados": {}, "ordem": 92, "ativo": true},
{"item": "caixa_nome_3", "tipo": "caixa_nome", "preco": 4500, "titulo": "Caixa de Estilo Mítica", "descricao": "Só Épicos e Lendários, os estilos que mais se notam no ranking.", "dados": {}, "ordem": 94, "ativo": true},
{"item": "booster_xp_3x_1h", "tipo": "booster", "preco": 600, "titulo": "Booster 3× XP", "descricao": "Triplica o XP do Season Pass durante 1 hora.", "dados": {"mult": 3, "horas": 1}, "ordem": 105, "ativo": true},
{"item": "booster_xp_2x_24h", "tipo": "booster", "preco": 2500, "titulo": "Booster 2× XP", "descricao": "Dobra o XP do Season Pass durante 24 horas.", "dados": {"mult": 2, "horas": 24}, "ordem": 115, "ativo": true}
]$loja$::jsonb)
on conflict (item) do nothing;

insert into public.catalogo_caixas
select * from jsonb_populate_recordset(null::public.catalogo_caixas, $caixas$[
{"caixa": "caixa_nome_2", "raridade": "raro", "ordem": 1, "ate": 70, "reembolso": 70, "premios": ["kira", "ice", "sand", "sage", "ocean_blue", "sunset", "titan", "cosmos", "forest"]},
{"caixa": "caixa_nome_2", "raridade": "epico", "ordem": 2, "ate": 95, "reembolso": 120, "premios": ["thunder", "sharingan", "void_eye", "demon_moon", "pink_devil", "glitch", "galaxy"]},
{"caixa": "caixa_nome_2", "raridade": "lendario", "ordem": 3, "ate": 100, "reembolso": 210, "premios": ["gold_king", "rainbow", "ryomen"]},
{"caixa": "caixa_nome_3", "raridade": "epico", "ordem": 1, "ate": 80, "reembolso": 280, "premios": ["thunder", "sharingan", "void_eye", "demon_moon", "pink_devil", "glitch", "galaxy"]},
{"caixa": "caixa_nome_3", "raridade": "lendario", "ordem": 2, "ate": 100, "reembolso": 520, "premios": ["gold_king", "rainbow", "ryomen"]}
]$caixas$::jsonb)
on conflict (caixa, raridade) do nothing;

commit;
