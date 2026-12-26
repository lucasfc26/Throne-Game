/** Executa tarefas uma por vez, na ordem de chegada. A falha de uma nao afeta as seguintes. */
export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();
  size = 0;
  run<T>(job: () => Promise<T> | T): Promise<T> {
    this.size++;
    const result = this.tail.then(job);
    this.tail = result.then(() => { this.size--; }, () => { this.size--; });
    return result;
  }
  idle(): Promise<unknown> { return this.tail; }
}
