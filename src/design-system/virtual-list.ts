export interface VirtualListOptions<T> {
  keyOf(item: T): string;
  createRow(document: Document, item: T, index: number): HTMLElement;
  updateRow(row: HTMLElement, item: T, index: number): void;
  rowHeight: number;
  overscan?: number;
}

/** Small framework-neutral fixed-row virtual list for application object trees. */
export class VirtualList<T> {
  private readonly content: HTMLElement;
  private readonly overscan: number;
  private readonly rows = new Map<string, HTMLElement>();
  private items: readonly T[] = [];
  private selectedKey: string | undefined;
  private readonly onScroll = (): void => this.render();
  private readonly onKeyDown = (event: KeyboardEvent): void => this.handleKeyDown(event);
  private readonly resizeObserver: ResizeObserver | undefined;

  public constructor(
    private readonly container: HTMLElement,
    private readonly options: VirtualListOptions<T>,
  ) {
    if (!Number.isFinite(options.rowHeight) || options.rowHeight <= 0) {
      throw new RangeError("VirtualList rowHeight must be a positive finite number");
    }
    this.overscan = Math.max(0, Math.floor(options.overscan ?? 5));
    this.container.dataset.virtualList = "true";
    this.container.setAttribute("role", "list");
    if (this.container.tabIndex < 0) this.container.tabIndex = 0;
    this.content = this.container.ownerDocument.createElement("div");
    this.content.dataset.virtualListContent = "";
    this.content.style.position = "relative";
    this.container.replaceChildren(this.content);
    this.container.addEventListener("scroll", this.onScroll, { passive: true });
    this.container.addEventListener("keydown", this.onKeyDown);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(this.onScroll);
      this.resizeObserver.observe(this.container);
    }
  }

  public get totalCount(): number {
    return this.items.length;
  }

  public get renderedCount(): number {
    return this.rows.size;
  }

  public update(items: readonly T[], selectedKey?: string): void {
    const activeElement = this.container.ownerDocument.activeElement;
    const activeRow = activeElement?.closest<HTMLElement>("[data-virtual-list-key]") ?? null;
    const focusedKey = activeRow !== null && this.container.contains(activeRow) ? activeRow.dataset.virtualListKey : undefined;
    const previousAnchor = this.items.length === 0
      ? undefined
      : this.options.keyOf(this.items[Math.min(this.items.length - 1, Math.floor(this.container.scrollTop / this.options.rowHeight))]!);
    const anchorOffset = this.container.scrollTop % this.options.rowHeight;
    const keys = new Set<string>();
    for (const item of items) {
      const key = this.options.keyOf(item);
      if (key.length === 0 || keys.has(key)) throw new Error(`VirtualList keys must be unique and non-empty: ${key}`);
      keys.add(key);
    }
    this.items = items;
    this.content.style.height = `${items.length * this.options.rowHeight}px`;
    if (previousAnchor !== undefined) {
      const anchorIndex = items.findIndex((item) => this.options.keyOf(item) === previousAnchor);
      if (anchorIndex >= 0) this.container.scrollTop = anchorIndex * this.options.rowHeight + anchorOffset;
    }
    this.render();
    if (focusedKey !== undefined && !keys.has(focusedKey)) {
      const first = this.items[0];
      if (first === undefined) this.container.focus({ preventScroll: true });
      else {
        const key = this.options.keyOf(first);
        this.scrollToKey(key);
        this.rows.get(key)?.querySelector<HTMLElement>("[data-virtual-list-focus], button, input, select, [tabindex='0']")?.focus({ preventScroll: true });
      }
    }
    if (selectedKey !== undefined && selectedKey !== this.selectedKey) this.scrollToKey(selectedKey);
    this.selectedKey = selectedKey;
  }

  public scrollToKey(key: string): void {
    const index = this.items.findIndex((item) => this.options.keyOf(item) === key);
    if (index < 0) return;
    const top = index * this.options.rowHeight;
    const bottom = top + this.options.rowHeight;
    if (top < this.container.scrollTop) this.container.scrollTop = top;
    else if (bottom > this.container.scrollTop + this.container.clientHeight) {
      this.container.scrollTop = Math.max(0, bottom - this.container.clientHeight);
    }
    this.render();
  }

  public dispose(): void {
    this.container.removeEventListener("scroll", this.onScroll);
    this.container.removeEventListener("keydown", this.onKeyDown);
    this.resizeObserver?.disconnect();
    this.rows.clear();
    this.items = [];
    this.content.remove();
    delete this.container.dataset.virtualList;
  }

  private render(): void {
    const rowHeight = this.options.rowHeight;
    const viewportHeight = Math.max(rowHeight, this.container.clientHeight || rowHeight * 8);
    const start = Math.max(0, Math.floor(this.container.scrollTop / rowHeight) - this.overscan);
    const end = Math.min(this.items.length, Math.ceil((this.container.scrollTop + viewportHeight) / rowHeight) + this.overscan);
    const focusedRow = this.container.ownerDocument.activeElement?.closest<HTMLElement>("[data-virtual-list-key]") ?? null;
    const focusedKey = focusedRow !== null && this.container.contains(focusedRow)
      ? focusedRow.dataset.virtualListKey
      : undefined;
    const indices = Array.from({ length: Math.max(0, end - start) }, (_, offset) => start + offset);
    if (focusedKey !== undefined) {
      const focusedIndex = this.items.findIndex((item) => this.options.keyOf(item) === focusedKey);
      if (focusedIndex >= 0 && (focusedIndex < start || focusedIndex >= end)) indices.push(focusedIndex);
    }
    indices.sort((left, right) => left - right);
    const wanted = new Set<string>();
    const orderedRows: HTMLElement[] = [];
    for (const index of indices) {
      const item = this.items[index];
      if (item === undefined) continue;
      const key = this.options.keyOf(item);
      wanted.add(key);
      let row = this.rows.get(key);
      if (row === undefined) {
        row = this.options.createRow(this.container.ownerDocument, item, index);
        this.rows.set(key, row);
      }
      row.dataset.virtualListKey = key;
      row.dataset.virtualListIndex = String(index);
      row.setAttribute("aria-posinset", String(index + 1));
      row.setAttribute("aria-setsize", String(this.items.length));
      row.style.position = "absolute";
      row.style.insetInline = "0";
      row.style.top = `${index * rowHeight}px`;
      row.style.minHeight = `${rowHeight}px`;
      this.options.updateRow(row, item, index);
      orderedRows.push(row);
    }
    for (const [key, row] of this.rows) {
      if (wanted.has(key)) continue;
      row.remove();
      this.rows.delete(key);
    }
    let cursor = this.content.firstElementChild;
    for (const row of orderedRows) {
      if (row === cursor) cursor = cursor.nextElementSibling;
      else this.content.insertBefore(row, cursor);
    }
    while (cursor !== null) {
      const next = cursor.nextElementSibling;
      cursor.remove();
      cursor = next;
    }
    this.content.dataset.virtualListRendered = String(this.rows.size);
    this.content.dataset.virtualListTotal = String(this.items.length);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !this.container.contains(target)) return;
    if (target instanceof HTMLInputElement && target.type === "color") return;
    const row = target.closest<HTMLElement>("[data-virtual-list-key]");
    if (row === null) return;
    const currentIndex = Number(row.dataset.virtualListIndex);
    if (!Number.isInteger(currentIndex)) return;
    let nextIndex: number | undefined;
    if (event.key === "ArrowDown") nextIndex = Math.min(this.items.length - 1, currentIndex + 1);
    else if (event.key === "ArrowUp") nextIndex = Math.max(0, currentIndex - 1);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = this.items.length - 1;
    else if (event.key === "PageDown") nextIndex = Math.min(this.items.length - 1, currentIndex + this.visibleRowCount());
    else if (event.key === "PageUp") nextIndex = Math.max(0, currentIndex - this.visibleRowCount());
    if (nextIndex === undefined || nextIndex === currentIndex || this.items.length === 0) return;
    event.preventDefault();
    const item = this.items[nextIndex];
    if (item === undefined) return;
    const key = this.options.keyOf(item);
    this.scrollToKey(key);
    this.rows.get(key)?.querySelector<HTMLElement>("[data-virtual-list-focus], button, input, select, [tabindex='0']")?.focus({ preventScroll: true });
  }

  private visibleRowCount(): number {
    return Math.max(1, Math.floor(this.container.clientHeight / this.options.rowHeight));
  }
}
