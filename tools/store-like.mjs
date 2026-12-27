// Imita a producao em volta do servidor, para os testes: a API da loja, que valida o token de lancamento, e o Nginx,
// que atende em um caminho (/throne), tira o prefixo e encaminha HTTP e WebSocket.
import { createServer, request } from 'node:http';

const listen = (server) => new Promise((done) => { server.listen(0, '127.0.0.1', () => done(server.address().port)); });
const stop = (server) => new Promise((done) => { server.close(() => done()); server.closeAllConnections(); });

/** players: { [token]: { userId, username, displayName } }. Um token pode ser vencido com expire(token). */
export async function startStore(players, credentials = { id: 'jogo-de-teste', secret: 'segredo-de-teste' }) {
  const valid = new Map(Object.entries(players));
  const server = createServer(async (req, res) => {
    let body = ''; for await (const part of req) body += part;
    const known = req.method === 'POST' && req.url === '/api/v1/integration/auth/validate' && req.headers['x-masel-client-id'] === credentials.id && req.headers['x-masel-client-secret'] === credentials.secret;
    const player = known ? valid.get(JSON.parse(body).token) : undefined;
    res.writeHead(player ? 200 : 401, { 'content-type': 'application/json' }).end(JSON.stringify(player ?? { message: 'Token de inicialização inválido' }));
  });
  const port = await listen(server);
  return {
    env: { MASEL_API_URL: `http://127.0.0.1:${port}/api/v1`, MASEL_CLIENT_ID: credentials.id, MASEL_CLIENT_SECRET: credentials.secret, TRUST_PROXY: '1' },
    expire: (token) => valid.delete(token), stop: () => stop(server),
  };
}

/** target(): porta do servidor do jogo, consultada a cada pedido. Fora do prefixo responde o site, em HTML; com o jogo parado, 502. */
export async function startProxy(target, prefix = '/throne') {
  const sockets = new Set();
  const inside = (url) => url.startsWith(`${prefix}/`), options = (req) => ({ host: '127.0.0.1', port: target(), method: req.method, path: req.url.slice(prefix.length), headers: { ...req.headers, 'x-forwarded-for': req.socket.remoteAddress } });
  const html = (res, status) => res.writeHead(status, { 'content-type': 'text/html' }).end(`<html><body>${status}</body></html>`);
  const server = createServer((req, res) => {
    if (!inside(req.url)) return html(res, 404);
    const up = request(options(req), (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }).on('error', () => (res.headersSent ? res.destroy() : html(res, 502)));
    req.pipe(up);
  });
  server.on('upgrade', (req, socket) => {
    const refuse = (status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.on('error', () => socket.destroy());
    if (!inside(req.url)) return refuse('404 Not Found');
    request(options(req)).on('error', () => refuse('502 Bad Gateway')).on('response', (r) => refuse(`${r.statusCode} ${r.statusMessage}`)).on('upgrade', (r, up, head) => {
      const raw = r.rawHeaders; let lines = ''; for (let i = 0; i < raw.length; i += 2) lines += `${raw[i]}: ${raw[i + 1]}\r\n`;
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${lines}\r\n`); if (head.length) socket.write(head);
      sockets.add(socket); up.on('error', () => socket.destroy()); up.on('close', () => socket.destroy()); socket.on('close', () => { sockets.delete(socket); up.destroy(); });
      up.pipe(socket); socket.pipe(up);
    }).end();
  });
  const port = await listen(server);
  return { url: `http://127.0.0.1:${port}${prefix}`, stop: async () => { for (const s of sockets) s.destroy(); await stop(server); } };
}
