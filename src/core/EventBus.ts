import type { GameEventMap, GameEventName, IEventBus } from '@contracts/index';

type Listener<K extends GameEventName> = (payload: GameEventMap[K]) => void;

export class EventBus implements IEventBus {
  private readonly listeners = new Map<GameEventName, Set<Listener<GameEventName>>>();

  on<K extends GameEventName>(event: K, handler: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as Listener<GameEventName>);
    return () => {
      set?.delete(handler as Listener<GameEventName>);
    };
  }

  once<K extends GameEventName>(event: K, handler: Listener<K>): () => void {
    const off = this.on(event, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  emit<K extends GameEventName>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[EventBus] listener error on "${event}":`, err);
      }
    }
  }
}
