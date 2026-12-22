// unica.js — uma só ferramenta aberta por pasta: duas a escrever no mesmo mapa perdiam escolhas.
// A primeira fica com um canal local (named pipe no Windows, socket nos outros) com o nome tirado
// dos caminhos; quem vier depois pergunta-lhe o endereço. O sistema liberta-o quando ela fecha.
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { rm } from 'node:fs/promises';

const NO_WINDOWS = process.platform === 'win32';

function canalDe(caminho) {
  const inteiro = path.resolve(caminho);
  const hash = createHash('sha256')
    .update(NO_WINDOWS ? inteiro.toLowerCase() : inteiro)
    .digest('hex')
    .slice(0, 16);
  return NO_WINDOWS ? `\\\\.\\pipe\\anigma-imagens-${hash}` : path.join(os.tmpdir(), `anigma-imagens-${hash}.sock`);
}

const escutarCanal = (servidor, canal) =>
  new Promise((resolver, rejeitar) => {
    servidor.once('error', rejeitar);
    servidor.listen(canal, () => {
      servidor.off('error', rejeitar);
      resolver();
    });
  });

function perguntar(canal) {
  return new Promise((resolver, rejeitar) => {
    let texto = '';
    const ligacao = net.connect(canal);
    ligacao.setEncoding('utf8');
    ligacao.setTimeout(5000, () => ligacao.destroy(new Error('A ferramenta que já está aberta não responde. Fecha-a (Ctrl+C) e tenta outra vez.')));
    ligacao.on('data', (d) => (texto += d));
    ligacao.on('end', () => {
      if (/^http:\/\/127\.0\.0\.1:\d+\/$/.test(texto)) resolver(texto);
      else rejeitar(new Error('Já há uma ferramenta aberta para esta pasta, mas não disse o endereço.'));
    });
    ligacao.on('error', rejeitar);
  });
}

// Devolve { aberta: endereço } se já houver uma para algum destes caminhos. Senão fica com eles e
// devolve { anunciar(endereço), largar() }: quem perguntar antes de haver endereço espera por ele.
export async function reservar(caminhos) {
  let anunciar;
  const endereco = new Promise((r) => (anunciar = r));
  const canais = [];
  const largar = () => Promise.all(canais.splice(0).map((c) => new Promise((r) => c.close(r))));

  // null se ficou com o canal, ou o endereço de quem já o tem
  async function ficarCom(canal, repetir = true) {
    const servidor = net.createServer((ligacao) => {
      ligacao.on('error', () => {}); // quem perguntou desligou-se a meio
      endereco.then((url) => ligacao.end(url));
    });
    try {
      await escutarCanal(servidor, canal);
      canais.push(servidor);
      return null;
    } catch (erro) {
      if (erro.code !== 'EADDRINUSE') throw erro;
    }
    try {
      return await perguntar(canal);
    } catch (erro) {
      // Fechou entretanto ou, fora do Windows, ficou o ficheiro de uma que foi abaixo
      if (!repetir || !['ECONNREFUSED', 'ENOENT'].includes(erro.code)) throw erro;
      if (!NO_WINDOWS) await rm(canal, { force: true });
      return ficarCom(canal, false);
    }
  }

  try {
    for (const canal of new Set(caminhos.map(canalDe))) {
      const aberta = await ficarCom(canal);
      if (aberta) {
        await largar();
        return { aberta };
      }
    }
  } catch (erro) {
    await largar();
    throw erro;
  }
  return { anunciar, largar };
}
