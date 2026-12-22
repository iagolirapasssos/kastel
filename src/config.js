// Configuração do site (valores públicos; nada aqui é segredo).
// Endereço padrão do servidor de retransmissão para o YouTube (pasta relay/), com wss:// e /ws no fim, por exemplo
// 'wss://kastel-relay-abc123-rj.a.run.app/ws'. Fica vazio no projeto aberto: cada pessoa informa o próprio na tela de
// transmissão (fica salvo só naquele navegador). A senha do retransmissor (RELAY_TOKEN) nunca vai para o código.
export const RELAY_URL = ''; // vazio: cada pessoa informa o próprio retransmissor na tela de transmissão
// Destinos aceitos pelo relay (a lista que vale de verdade é a do servidor, em relay/server.js).
// Só RTMPS: o RTMP sem cifra (rtmp://a.rtmp.youtube.com/live2) usa a mesma chave, mas não chegou ao YouTube a partir
// do Cloud Run nos testes; pelo RTMPS funciona e ainda vai cifrado. Quem tinha o RTMP salvo passa a usar o RTMPS.
export const YT_INGEST = [
  ['rtmps://a.rtmps.youtube.com:443/live2', 'YouTube · RTMPS (cifrado, recomendado)'],
  ['rtmps://b.rtmps.youtube.com:443/live2?backup=1', 'YouTube · RTMPS reserva']
];
export const YT_ALIAS = { 'rtmp://a.rtmp.youtube.com/live2': 'rtmps://a.rtmps.youtube.com:443/live2', 'rtmp://b.rtmp.youtube.com/live2?backup=1': 'rtmps://b.rtmps.youtube.com:443/live2?backup=1' };
