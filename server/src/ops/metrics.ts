import { Injectable } from '@nestjs/common';
import { collectDefaultMetrics, Counter, Gauge, Histogram, Registry } from 'prom-client';

@Injectable()
export class Metrics {
  readonly registry = new Registry();
  private readonly registers = [this.registry];
  readonly connections = new Gauge({ name: 'throne_connections', help: 'Conexoes WebSocket abertas', registers: this.registers });
  readonly playersOnline = new Gauge({ name: 'throne_players_online', help: 'Jogadores autenticados conectados', registers: this.registers });
  readonly lobbies = new Gauge({ name: 'throne_lobbies', help: 'Salas abertas', registers: this.registers });
  readonly gamesActive = new Gauge({ name: 'throne_games_active', help: 'Partidas em andamento', registers: this.registers });
  readonly gamesFinished = new Counter({ name: 'throne_games_finished_total', help: 'Partidas encerradas', registers: this.registers });
  readonly rounds = new Histogram({ name: 'throne_round_resolution_ms', help: 'Tempo de resolucao da rodada no motor (ms)', buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000], registers: this.registers });
  readonly roundCommit = new Histogram({ name: 'throne_round_commit_ms', help: 'Tempo para gravar a rodada (ms)', buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000], registers: this.registers });
  readonly roundFailures = new Counter({ name: 'throne_round_failures_total', help: 'Falhas ao resolver ou gravar rodadas', registers: this.registers });
  readonly messages = new Counter({ name: 'throne_messages_total', help: 'Pedidos WebSocket por tipo e resultado', labelNames: ['type', 'result'], registers: this.registers });
  readonly orders = new Counter({ name: 'throne_orders_total', help: 'Ordens recebidas por resultado', labelNames: ['result'], registers: this.registers });
  constructor() { collectDefaultMetrics({ register: this.registry }); }
}
