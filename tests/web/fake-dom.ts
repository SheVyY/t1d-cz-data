// Just enough DOM for the chart helpers that run after Vega draws, so their tests need no
// browser and no jsdom dependency. Selectors: a tag name or a single ".class". Events do not
// bubble; a <dialog> needs only showModal() and close().

export interface Rect {
  left: number;
  right: number;
  width: number;
  height: number;
}

export const NO_RECT: Rect = { left: 0, right: 0, width: 0, height: 0 };

export interface FakeEvent {
  type: string;
  target: FakeNode;
  preventDefault(): void;
}

export class FakeNode {
  readonly tagName: string;
  readonly attrs = new Map<string, string>();
  readonly style: Record<string, string> = {};
  children: FakeNode[] = [];
  parent: FakeNode | null = null;
  hidden = false;
  open = false;
  type = "";
  clientWidth = 0;
  clientHeight = 0;
  focusCalls: unknown[] = [];
  rect: (node: FakeNode) => Rect = () => NO_RECT;
  private ownText = "";
  private readonly listeners = new Map<string, Array<(event: FakeEvent) => void>>();

  constructor(tagName: string) {
    this.tagName = tagName.toLowerCase();
  }

  get className(): string {
    return this.attrs.get("class") ?? "";
  }
  set className(value: string) {
    this.attrs.set("class", value);
  }
  get textContent(): string {
    return this.ownText + this.children.map((c) => c.textContent).join("");
  }
  set textContent(value: string) {
    this.ownText = value;
    this.children = [];
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  appendChild(node: FakeNode): FakeNode {
    node.remove();
    node.parent = this;
    this.children.push(node);
    return node;
  }
  append(...nodes: FakeNode[]): void {
    for (const node of nodes) this.appendChild(node);
  }
  insertBefore(node: FakeNode, ref: FakeNode): void {
    node.remove();
    node.parent = this;
    const at = this.children.indexOf(ref);
    this.children.splice(at < 0 ? this.children.length : at, 0, node);
  }
  replaceChildren(...nodes: FakeNode[]): void {
    this.children = [];
    this.ownText = "";
    this.append(...nodes);
  }
  matches(selector: string): boolean {
    return selector.startsWith(".")
      ? this.className.split(" ").includes(selector.slice(1))
      : this.tagName === selector;
  }
  querySelectorAll(selector: string): FakeNode[] {
    return this.children.flatMap((c) => [
      ...(c.matches(selector) ? [c] : []),
      ...c.querySelectorAll(selector),
    ]);
  }
  querySelector(selector: string): FakeNode | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  closest(selector: string): FakeNode | null {
    let node: FakeNode | null = this;
    while (node && !node.matches(selector)) node = node.parent;
    return node;
  }
  getBoundingClientRect(): Rect {
    return this.rect(this);
  }
  remove(): void {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
  focus(options?: unknown): void {
    this.focusCalls.push(options);
  }
  addEventListener(type: string, listener: (event: FakeEvent) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  dispatch(type: string): void {
    const event = { type, target: this, preventDefault() {} };
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
  click(): void {
    this.dispatch("click");
  }
  showModal(): void {
    this.open = true;
  }
  close(): void {
    if (!this.open) return;
    this.open = false;
    this.dispatch("close");
  }
}

export function el(
  tagName: string,
  attrs: Record<string, string> = {},
  children: FakeNode[] = []
): FakeNode {
  const node = new FakeNode(tagName);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

type Globals = { document?: unknown; window?: unknown };

/** Puts a fake `document` (and optionally `window`) on globalThis; returns the undo. */
export function installGlobals(extra: Partial<Globals> = {}, root?: object): () => void {
  const g = globalThis as Globals;
  const before: Globals = { document: g.document, window: g.window };
  g.document = {
    ...root,
    createElement: (tag: string) => new FakeNode(tag),
    createElementNS: (_ns: string, tag: string) => new FakeNode(tag),
    createTextNode: (text: string) => {
      const node = new FakeNode("#text");
      node.textContent = text;
      return node;
    },
  };
  if ("window" in extra) g.window = extra.window;
  return () => {
    g.document = before.document;
    g.window = before.window;
  };
}
