// The messages waiting for the agent. Shared by the dev server's session and the browser editor, so no Node APIs.

const MAX_WAITING = 20;
let counter = 0;

/**
 * Sent while the agent works, started one after another when it is free. A failed turn or Stop
 * pauses the queue: the next message would build on an unfinished change.
 *
 * @param {object} opts
 * @param {() => boolean} opts.free whether a message may start now
 * @param {(item: object) => void} opts.start
 * @param {(queue: MessageQueue) => void} opts.onChange
 * @param {object[]} [opts.items] left over from the last run: they wait for "Continue"
 */
export class MessageQueue {
  constructor({ free, start, onChange, items = [] }) {
    Object.assign(this, { free, start, onChange, items, paused: items.length > 0 });
  }

  add({ message, element, page }) {
    if (this.items.length >= MAX_WAITING) throw Object.assign(new Error(`${MAX_WAITING} messages are already waiting.`), { status: 409 });
    this.items.push({ id: `q${Date.now().toString(36)}-${++counter}`, message, element, page });
    this.onChange(this);
  }

  find(id) {
    const item = this.items.find((i) => i.id === id);
    if (!item) throw Object.assign(new Error('That message is no longer waiting.'), { status: 404 });
    return item;
  }

  /** Takes a message out: to edit it, delete it or send it out of turn. */
  take(id) {
    const item = this.find(id);
    this.items = this.items.filter((i) => i !== item);
    if (!this.items.length) this.paused = false;
    this.onChange(this);
    return item;
  }

  pause() {
    if (!this.items.length || this.paused) return;
    this.paused = true;
    this.onChange(this);
  }

  resume() {
    this.paused = false;
    this.onChange(this);
    this.next();
  }

  clear() {
    this.items = [];
    this.paused = false;
    this.onChange(this);
  }

  /** Starts the next message if the agent is free. */
  next() {
    if (!this.paused && this.items.length && this.free()) this.start(this.take(this.items[0].id));
  }

  /** For the panel: no HTML of the elements. */
  view() {
    return {
      paused: this.paused,
      items: this.items.map(({ id, message, element }) => ({ id, text: message, where: element?.src ?? element?.selector })),
    };
  }
}
