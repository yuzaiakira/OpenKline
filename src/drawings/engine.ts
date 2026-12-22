import { builtInDrawingTools } from "./geometry.js";
import {
  DrawingLifecycleError,
  DrawingValidationError,
  type DrawingApi,
  type DrawingAlert,
  type DrawingCoordinateConverter,
  type DrawingDocument,
  type DrawingHit,
  type DrawingOptions,
  type DrawingPoint,
  type DrawingPreviewPatch,
  type DrawingRenderItem,
  type DrawingSnapshot,
  type DrawingSnapMode,
  type DrawingStyle,
  type DrawingTemplate,
  type DrawingGroup,
  type DrawingWorkspaceState,
  type DrawingInputValue,
  type DrawingVisibility,
  type DrawingToolDefinition,
} from "./types.js";

interface DrawingEngineHistoryState {
  readonly drawings: DrawingSnapshot[];
  readonly groups: DrawingGroup[];
  readonly templates: DrawingTemplate[];
  readonly defaults: Readonly<Record<string, string>>;
  readonly favorites: string[];
  readonly recentTools: string[];
  readonly keepDrawing: boolean;
  readonly snapMode: DrawingSnapMode;
}

export class DrawingEngine {
  private readonly tools = new Map<string, DrawingToolDefinition>();
  private readonly drawings = new Map<string, DrawingSnapshot>();
  private readonly previews = new Map<string, DrawingSnapshot>();
  private readonly undoStack: DrawingEngineHistoryState[] = [];
  private readonly redoStack: DrawingEngineHistoryState[] = [];
  private hitTestOrderCache: DrawingSnapshot[] | null = null;
  private readonly groups = new Map<string, DrawingGroup>();
  private readonly templates = new Map<string, DrawingTemplate>();
  private readonly defaults = new Map<string, string>();
  private favorites: string[] = [];
  private recentTools: string[] = [];
  private keepDrawing = false;
  private snapMode: DrawingSnapMode = "none";
  private nextId = 1;
  private nextGroupId = 1;
  private disposed = false;

  public constructor() {
    for (const tool of builtInDrawingTools) this.registerTool(tool);
    this.installBuiltInTemplates();
  }

  /** Return a defensive catalog for tool palettes and settings dialogs. */
  public getTools(): DrawingToolDefinition[] {
    this.assertAlive();
    return [...this.tools.values()];
  }

  public hasTool(type: string): boolean {
    this.assertAlive();
    return this.tools.has(type);
  }

  public setToolUsage(type: string): void {
    this.assertAlive();
    if (!this.tools.has(type)) throw new Error(`Unknown drawing tool: ${type}`);
    this.recentTools = [type, ...this.recentTools.filter((item) => item !== type)].slice(0, 12);
  }

  public registerTool(tool: DrawingToolDefinition): void {
    this.assertAlive();
    if (this.tools.has(tool.type)) throw new Error(`Drawing tool already registered: ${tool.type}`);
    if (!Number.isInteger(tool.minPoints) || !Number.isInteger(tool.maxPoints) || tool.minPoints < 1 || tool.maxPoints < tool.minPoints) throw new DrawingValidationError(`Invalid point bounds for drawing tool: ${tool.type}`);
    this.tools.set(tool.type, tool);
  }

  public unregisterTool(type: string): boolean {
    this.assertAlive();
    return this.tools.delete(type);
  }

  public getTool(type: string): DrawingToolDefinition {
    this.assertAlive();
    return this.requireTool(type);
  }

  public create(type: string, options: DrawingOptions): DrawingApi {
    this.assertAlive();
    const tool = this.requireTool(type);
    let id = options.id ?? `drawing-${this.nextId++}`;
    while (this.drawings.has(id)) id = `drawing-${this.nextId++}`;
    if (this.drawings.has(id)) throw new Error(`Drawing id already exists: ${id}`);
    const template = options.templateId === undefined ? undefined : this.templates.get(options.templateId);
    if (options.templateId !== undefined && template === undefined) throw new DrawingValidationError(`Unknown drawing template: ${options.templateId}`);
    if (template !== undefined && template.toolType !== type) throw new DrawingValidationError("Drawing template tool type does not match drawing tool");
    const defaultTemplateId = options.templateId ?? this.defaults.get(type);
    const appliedTemplate = template ?? (defaultTemplateId === undefined ? undefined : this.templates.get(defaultTemplateId));
    const snapshot: DrawingSnapshot = {
      id,
      type,
      ...(options.name === undefined ? {} : { name: options.name }),
      points: options.points.map((point) => ({ ...point })),
      style: { ...(appliedTemplate?.style ?? this.tools.get(type)?.settings?.defaultStyle ?? {}), ...(options.style ?? {}) },
      ...(options.inputs === undefined && appliedTemplate?.inputs === undefined ? {} : { inputs: { ...(appliedTemplate?.inputs ?? {}), ...(options.inputs ?? {}) } }),
      ...(options.text === undefined ? {} : { text: options.text }),
      zIndex: options.zIndex ?? 0,
      ...(options.visibility === undefined ? {} : { visibility: { ...options.visibility } }),
      ...(options.alert === undefined ? {} : { alert: { ...options.alert } }),
      ...(options.groupId === undefined ? {} : { groupId: options.groupId }),
      ...(appliedTemplate === undefined ? {} : { templateId: appliedTemplate.id }),
    };
    if (snapshot.groupId !== undefined) this.requireGroup(snapshot.groupId);
    validateStyle(snapshot.style);
    tool.validate(snapshot);
    this.mutate(() => this.drawings.set(id, snapshot));
    this.setToolUsage(type);
    return this.api(id);
  }

  public clone(id: string, options: { readonly id?: string; readonly name?: string } = {}): DrawingApi {
    this.assertAlive();
    const source = this.require(id);
    return this.create(source.type, {
      ...(options.id === undefined ? {} : { id: options.id }),
      name: options.name ?? `${source.name ?? source.type} copy`,
      points: source.points,
      style: source.style,
      ...(source.inputs === undefined ? {} : { inputs: source.inputs }),
      ...(source.text === undefined ? {} : { text: source.text }),
      zIndex: source.zIndex + 1,
      ...(source.visibility === undefined ? {} : { visibility: source.visibility }),
      ...(source.alert === undefined ? {} : { alert: { ...source.alert } }),
      ...(source.groupId === undefined ? {} : { groupId: source.groupId }),
      ...(source.templateId === undefined ? {} : { templateId: source.templateId }),
    });
  }

  public remove(id: string): void {
    this.assertAlive();
    if (!this.drawings.has(id)) throw new Error(`Unknown drawing: ${id}`);
    this.mutate(() => { this.previews.delete(id); this.drawings.delete(id); });
  }

  public get(id: string): DrawingSnapshot {
    this.assertAlive();
    return cloneSnapshot(this.effective(id));
  }

  public getAll(): DrawingSnapshot[] {
    this.assertAlive();
    return [...this.drawings.keys()]
      .map((id) => this.effective(id))
      .sort((left, right) => left.zIndex - right.zIndex)
      .map(cloneSnapshot);
  }

  /** Return committed drawings only; settings previews must not be persisted. */
  public getCommittedAll(): DrawingSnapshot[] {
    this.assertAlive();
    return [...this.drawings.values()]
      .sort((left, right) => left.zIndex - right.zIndex)
      .map(cloneSnapshot);
  }

  /** Apply a validated, non-history preview used by settings editors. */
  public preview(id: string, patch: DrawingPreviewPatch): void {
    this.assertAlive();
    const current = this.effective(id);
    let next: DrawingSnapshot = {
      ...current,
      ...(patch.name === undefined ? {} : { name: patch.name }),
      ...(patch.points === undefined ? {} : { points: patch.points.map((point) => ({ ...point })) }),
      ...(patch.style === undefined ? {} : {
        style: {
          ...current.style,
          ...patch.style,
          ...(patch.style.textStyle === undefined ? {} : { textStyle: { ...current.style.textStyle, ...patch.style.textStyle } }),
        },
      }),
      ...(patch.inputs === undefined ? {} : { inputs: cloneInputs(patch.inputs) }),
      ...(patch.text === undefined ? {} : { text: patch.text }),
      ...(patch.visibility === undefined ? {} : { visibility: { ...patch.visibility } }),
    };
    if (Object.prototype.hasOwnProperty.call(patch, "alert")) {
      if (patch.alert === null || patch.alert === undefined) {
        const { alert: _alert, ...withoutAlert } = next;
        next = withoutAlert;
      } else {
        next = { ...next, alert: { ...patch.alert } };
      }
    }
    if (Object.prototype.hasOwnProperty.call(patch, "templateId")) {
      if (patch.templateId === null || patch.templateId === undefined) {
        const { templateId: _templateId, ...withoutTemplate } = next;
        next = withoutTemplate;
      } else {
        const template = this.requireTemplate(patch.templateId);
        if (template.toolType !== next.type) throw new DrawingValidationError("Drawing template tool type does not match drawing tool");
        next = { ...next, templateId: patch.templateId };
      }
    }
    if (next.name !== undefined && (next.name.trim().length === 0 || next.name.trim().length > 120)) throw new DrawingValidationError("Drawing name must contain 1–120 characters");
    validateStyle(next.style);
    if (next.visibility !== undefined) validateVisibility(next.visibility);
    if (next.alert !== undefined) validateAlert(next.alert);
    this.requireTool(next.type).validate(next);
    this.previews.set(id, next);
  }

  public clearPreview(id: string): void {
    this.assertAlive();
    this.previews.delete(id);
  }

  /** Commit a settings preview as one undoable drawing transaction. */
  public commitPreview(id: string): boolean {
    this.assertAlive();
    const preview = this.previews.get(id);
    if (preview === undefined) return false;
    const current = this.require(id);
    this.previews.delete(id);
    if (JSON.stringify(current) === JSON.stringify(preview)) return false;
    this.recordHistory();
    this.drawings.set(id, cloneSnapshot(preview));
    this.redoStack.length = 0;
    return true;
  }

  public setName(id: string, name: string): void {
    this.assertAlive();
    const current = this.require(id);
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    const normalized = name.trim();
    if (normalized.length === 0 || normalized.length > 120) throw new DrawingValidationError("Drawing name must contain 1–120 characters");
    this.mutate(() => this.drawings.set(id, { ...current, name: normalized }));
  }

  public setInputs(id: string, inputs: Readonly<Record<string, DrawingInputValue>>): void {
    this.assertAlive();
    const current = this.require(id);
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    this.mutate(() => this.drawings.set(id, { ...current, inputs: cloneInputs(inputs) }));
  }

  public setVisibility(id: string, visibility: DrawingVisibility): void {
    this.assertAlive();
    const current = this.require(id);
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    validateVisibility(visibility);
    this.mutate(() => this.drawings.set(id, { ...current, visibility: { ...visibility } }));
  }

  public setAlert(id: string, alert: DrawingAlert | null): void {
    this.assertAlive();
    const current = this.require(id);
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    if (alert !== null) validateAlert(alert);
    this.mutate(() => {
      const next = { ...current } as DrawingSnapshot & { alert?: DrawingAlert };
      if (alert === null) delete next.alert;
      else next.alert = { ...alert };
      this.drawings.set(id, next);
    });
  }

  public getGroups(): DrawingGroup[] {
    this.assertAlive();
    return [...this.groups.values()].map((group) => ({ ...group }));
  }

  public createGroup(name: string, parentId: string | null = null): DrawingGroup {
    this.assertAlive();
    const normalized = name.trim();
    if (normalized.length === 0) throw new DrawingValidationError("Drawing group name cannot be empty");
    if (parentId !== null && !this.groups.has(parentId)) throw new DrawingValidationError(`Unknown drawing group: ${parentId}`);
    let id = `drawing-group-${this.nextGroupId++}`;
    while (this.groups.has(id)) id = `drawing-group-${this.nextGroupId++}`;
    const group: DrawingGroup = { id, name: normalized, parentId, visible: true, locked: false, zIndex: this.groups.size };
    this.mutateWorkspace(() => this.groups.set(id, group));
    return { ...group };
  }

  public renameGroup(id: string, name: string): void {
    this.assertAlive();
    const group = this.requireGroup(id);
    const normalized = name.trim();
    if (normalized.length === 0) throw new DrawingValidationError("Drawing group name cannot be empty");
    this.mutateWorkspace(() => this.groups.set(id, { ...group, name: normalized }));
  }

  public setGroupVisibility(id: string, visible: boolean): void {
    this.assertAlive();
    const group = this.requireGroup(id);
    this.mutateWorkspace(() => this.groups.set(id, { ...group, visible }));
  }

  public setGroupLocked(id: string, locked: boolean): void {
    this.assertAlive();
    const group = this.requireGroup(id);
    this.mutateWorkspace(() => this.groups.set(id, { ...group, locked }));
  }

  public deleteGroup(id: string, moveChildrenToParent = true): void {
    this.assertAlive();
    const group = this.requireGroup(id);
    const parentId = moveChildrenToParent ? group.parentId : null;
    this.mutateWorkspace(() => {
      for (const [drawingId, drawing] of this.drawings) {
        if (drawing.groupId === id) {
          if (moveChildrenToParent) {
            const next = { ...drawing };
            if (parentId === null) delete (next as { groupId?: string }).groupId;
            else next.groupId = parentId;
            this.drawings.set(drawingId, next);
          }
          else this.drawings.delete(drawingId);
        }
      }
      for (const [childId, child] of this.groups) if (child.parentId === id) this.groups.set(childId, { ...child, parentId });
      this.groups.delete(id);
    });
  }

  public assignGroup(id: string, groupId: string | null): void {
    this.assertAlive();
    const drawing = this.require(id);
    if (groupId !== null) this.requireGroup(groupId);
    if (this.isGroupLocked(groupId)) return;
    const next = { ...drawing };
    if (groupId === null) delete (next as { groupId?: string }).groupId;
    else next.groupId = groupId;
    this.mutate(() => this.drawings.set(id, next));
  }

  public getTemplates(toolType?: string): DrawingTemplate[] {
    this.assertAlive();
    return [...this.templates.values()].filter((template) => toolType === undefined || template.toolType === toolType).map((template) => ({ ...template, style: { ...template.style }, ...(template.inputs === undefined ? {} : { inputs: cloneInputs(template.inputs) }) }));
  }

  public saveTemplate(name: string, toolType: string, style: DrawingStyle, inputs?: Readonly<Record<string, DrawingInputValue>>): DrawingTemplate {
    this.assertAlive();
    if (!this.tools.has(toolType)) throw new DrawingValidationError(`Unknown drawing tool: ${toolType}`);
    const normalized = name.trim();
    if (normalized.length === 0) throw new DrawingValidationError("Drawing template name cannot be empty");
    const now = Date.now();
    const template: DrawingTemplate = { id: `drawing-template-${now}-${this.templates.size}`, name: normalized, toolType, style: { ...style }, ...(inputs === undefined ? {} : { inputs: cloneInputs(inputs) }), createdAt: now, updatedAt: now };
    this.mutateWorkspace(() => this.templates.set(template.id, template));
    return { ...template, style: { ...template.style } };
  }

  public renameTemplate(id: string, name: string): void {
    this.assertAlive();
    const template = this.requireTemplate(id);
    if (template.builtIn === true) throw new DrawingValidationError("Built-in drawing templates cannot be renamed");
    const normalized = name.trim();
    if (normalized.length === 0) throw new DrawingValidationError("Drawing template name cannot be empty");
    this.mutateWorkspace(() => this.templates.set(id, { ...template, name: normalized, updatedAt: Date.now() }));
  }

  public deleteTemplate(id: string): void {
    this.assertAlive();
    const template = this.requireTemplate(id);
    if (template.builtIn === true) throw new DrawingValidationError("Built-in drawing templates cannot be deleted");
    this.mutateWorkspace(() => {
      this.templates.delete(id);
      for (const [toolType, templateId] of this.defaults) if (templateId === id) this.defaults.delete(toolType);
    });
  }

  public applyTemplate(id: string, templateId: string): void {
    this.assertAlive();
    const current = this.require(id);
    const template = this.requireTemplate(templateId);
    if (template.toolType !== current.type) throw new DrawingValidationError("Template tool type does not match drawing tool");
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    const next: DrawingSnapshot = {
      ...current,
      style: { ...template.style, ...(current.style.visible === undefined ? {} : { visible: current.style.visible }), ...(current.style.locked === undefined ? {} : { locked: current.style.locked }) },
      ...(template.inputs === undefined ? {} : { inputs: cloneInputs(template.inputs) }),
      templateId,
    };
    this.requireTool(current.type).validate(next);
    this.mutateWorkspace(() => this.drawings.set(id, next));
  }

  public setDefaultTemplate(toolType: string, templateId: string | null): void {
    this.assertAlive();
    if (!this.tools.has(toolType)) throw new DrawingValidationError(`Unknown drawing tool: ${toolType}`);
    if (templateId === null) this.mutateWorkspace(() => this.defaults.delete(toolType));
    else if (this.requireTemplate(templateId).toolType !== toolType) throw new DrawingValidationError("Template tool type does not match drawing tool");
    else this.mutateWorkspace(() => this.defaults.set(toolType, templateId));
  }

  public setFavorites(types: readonly string[]): void {
    this.assertAlive();
    this.mutateWorkspace(() => { this.favorites = [...new Set(types)].filter((type) => this.tools.has(type)); });
  }

  public setKeepDrawing(value: boolean): void { this.assertAlive(); this.mutateWorkspace(() => { this.keepDrawing = value; }); }
  public setSnapMode(value: DrawingSnapMode): void { this.assertAlive(); this.mutateWorkspace(() => { this.snapMode = value; }); }
  public getWorkspaceState(): DrawingWorkspaceState {
    this.assertAlive();
    return { version: 1, groups: this.getGroups(), templates: this.getTemplates(), defaults: Object.fromEntries(this.defaults), favorites: [...this.favorites], recentTools: [...this.recentTools], keepDrawing: this.keepDrawing, snapMode: this.snapMode };
  }

  public restoreWorkspaceState(value: unknown): void {
    this.assertAlive();
    if (!isWorkspaceState(value)) throw new DrawingValidationError("Unsupported drawing workspace state");
    this.groups.clear();
    this.templates.clear();
    this.defaults.clear();
    for (const group of value.groups) this.groups.set(group.id, { ...group });
    for (const template of value.templates) if (this.tools.has(template.toolType)) this.templates.set(template.id, { ...template, style: { ...template.style }, ...(template.inputs === undefined ? {} : { inputs: cloneInputs(template.inputs) }) });
    for (const [toolType, templateId] of Object.entries(value.defaults)) if (this.tools.has(toolType) && this.templates.has(templateId)) this.defaults.set(toolType, templateId);
    this.favorites = [...value.favorites].filter((type) => this.tools.has(type));
    this.recentTools = [...value.recentTools].filter((type) => this.tools.has(type)).slice(0, 12);
    this.keepDrawing = value.keepDrawing;
    this.snapMode = value.snapMode;
  }

  public hitTest(x: number, y: number, converter: DrawingCoordinateConverter, bounds: { left: number; right: number; top: number; bottom: number }, tolerance = 6, predicate?: (snapshot: DrawingSnapshot) => boolean): DrawingHit | null {
    this.assertAlive();
    // Keep topmost-first order between drawing mutations. The old path built,
    // sorted, deep-cloned, and reversed every snapshot on every pointer query.
    // Coordinates and geometry remain evaluated against the current converter
    // so pan, zoom, pane resize, and custom tools retain their exact semantics.
    this.hitTestOrderCache ??= [...this.drawings.values()].sort((left, right) => left.zIndex - right.zIndex).reverse();
    const candidates = this.hitTestOrderCache;
    for (const drawing of candidates) {
      const current = this.previews.get(drawing.id) ?? drawing;
      if (current.style.visible === false || !this.isGroupVisible(current.groupId)) continue;
      if (predicate !== undefined && !predicate(current)) continue;
      const tool = this.requireTool(current.type);
      const pointIndex = current.points.findIndex((point) => Math.hypot(x - converter.xForTime(point.time), y - converter.yForPrice(point.price)) <= tolerance);
      if (pointIndex >= 0) return { id: current.id, pointIndex };
      const geometryHit = tool.hitTest(current, x, y, converter, bounds, tolerance);
      if (geometryHit >= 0) return { id: current.id, pointIndex: null };
    }
    return null;
  }

  public getRenderItems(converter: DrawingCoordinateConverter, bounds: { left: number; right: number; top: number; bottom: number }, predicate?: (snapshot: DrawingSnapshot) => boolean): DrawingRenderItem[] {
    this.assertAlive();
    return this.getAll()
      .filter((drawing) => drawing.style.visible !== false && this.isGroupVisible(drawing.groupId))
      .filter((drawing) => predicate === undefined || predicate(drawing))
      .map((snapshot) => ({
        snapshot,
        geometries: this.requireTool(snapshot.type).getGeometry(snapshot, converter, bounds),
      }));
  }

  public setPoints(id: string, points: readonly DrawingPoint[]): void {
    this.assertAlive();
    const current = this.require(id);
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    const next = { ...current, points: points.map((point) => ({ ...point })) };
    this.requireTool(current.type).validate(next);
    this.mutate(() => this.drawings.set(id, next));
  }

  public setStyle(id: string, style: DrawingStyle): void {
    this.assertAlive();
    const current = this.require(id);
    if (this.isGroupLocked(current.groupId)) return;
    validateStyle(style);
    this.mutate(() => this.drawings.set(id, { ...current, style: { ...current.style, ...style } }));
  }

  public setVisible(id: string, visible: boolean): void { this.setStyle(id, { visible }); }
  public setLocked(id: string, locked: boolean): void { this.setStyle(id, { locked }); }

  public setText(id: string, text: string): void {
    this.assertAlive();
    const current = this.require(id);
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    const next = { ...current, text };
    this.requireTool(current.type).validate(next);
    this.mutate(() => this.drawings.set(id, next));
  }

  public setZIndex(id: string, zIndex: number): void {
    this.assertAlive();
    if (!Number.isFinite(zIndex)) throw new DrawingValidationError("Drawing zIndex must be finite");
    const current = this.require(id);
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    this.mutate(() => this.drawings.set(id, { ...current, zIndex }));
  }

  public move(id: string, deltaTime: number, deltaPrice: number): void {
    this.assertAlive();
    const current = this.require(id);
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    if (!Number.isFinite(deltaTime) || !Number.isFinite(deltaPrice)) throw new DrawingValidationError("Drawing movement requires finite deltas");
    const next = { ...current, points: current.points.map((point) => ({ time: Math.max(0, Math.round(point.time + deltaTime)), price: point.price + deltaPrice })) };
    this.requireTool(current.type).validate(next);
    this.mutate(() => this.drawings.set(id, next));
  }

  public movePoint(id: string, pointIndex: number, point: { time: number; price: number }): void {
    this.assertAlive();
    const current = this.require(id);
    if (current.style.locked === true || this.isGroupLocked(current.groupId)) return;
    if (pointIndex < 0 || pointIndex >= current.points.length) throw new RangeError(`Invalid drawing point index: ${pointIndex}`);
    const points = current.points.map((candidate, index) => index === pointIndex ? { time: Math.max(0, Math.round(point.time)), price: point.price } : { ...candidate });
    const next = { ...current, points };
    this.requireTool(current.type).validate(next);
    this.mutate(() => this.drawings.set(id, next));
  }

  public serialize(): DrawingDocument {
    this.assertAlive();
    return { version: 1, drawings: this.getCommittedAll() };
  }

  public validate(document: unknown): void {
    this.assertAlive();
    if (!isDocument(document)) throw new DrawingValidationError("Unsupported drawing document version");
    const ids = new Set<string>();
    for (const drawing of document.drawings) {
      if (ids.has(drawing.id)) throw new DrawingValidationError(`Duplicate drawing id: ${drawing.id}`);
      ids.add(drawing.id);
      this.requireTool(drawing.type).validate(drawing);
    }
  }

  public restore(document: unknown): void {
    this.assertAlive();
    this.validate(document);
    const validated = document as DrawingDocument;
    const next = new Map<string, DrawingSnapshot>();
    for (const drawing of validated.drawings) {
      next.set(drawing.id, cloneSnapshot(drawing));
    }
    this.recordHistory();
    this.previews.clear();
    this.drawings.clear();
    for (const [id, drawing] of next) this.drawings.set(id, drawing);
    this.redoStack.length = 0;
  }

  public undo(): boolean { return this.restoreHistory(this.undoStack, this.redoStack); }
  public redo(): boolean { return this.restoreHistory(this.redoStack, this.undoStack); }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.drawings.clear();
    this.previews.clear();
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }

  private api(id: string): DrawingApi {
    return {
      id,
      type: this.get(id).type,
      getSnapshot: () => this.get(id),
      setName: (name) => this.setName(id, name),
      setPoints: (points) => this.setPoints(id, points),
      setInputs: (inputs) => this.setInputs(id, inputs),
      setVisibility: (visibility) => this.setVisibility(id, visibility),
      setAlert: (alert) => this.setAlert(id, alert),
      setStyle: (style) => this.setStyle(id, style),
      setVisible: (visible) => this.setVisible(id, visible),
      setLocked: (locked) => this.setLocked(id, locked),
      setText: (text) => this.setText(id, text),
      setZIndex: (zIndex) => this.setZIndex(id, zIndex),
      remove: () => this.remove(id),
    };
  }

  private mutate(action: () => void): void {
    this.recordHistory();
    action();
    this.redoStack.length = 0;
  }

  private mutateWorkspace(action: () => void): void {
    this.recordHistory();
    action();
    this.redoStack.length = 0;
  }

  private recordHistory(): void {
    this.hitTestOrderCache = null;
    this.undoStack.push(this.captureHistoryState());
    if (this.undoStack.length > 100) this.undoStack.shift();
  }

  private restoreHistory(from: DrawingEngineHistoryState[], to: DrawingEngineHistoryState[]): boolean {
    this.assertAlive();
    const previous = from.pop();
    if (previous === undefined) return false;
    to.push(this.captureHistoryState());
    this.restoreHistoryState(previous);
    return true;
  }

  private captureHistoryState(): DrawingEngineHistoryState {
    return {
      drawings: [...this.drawings.values()].sort((left, right) => left.zIndex - right.zIndex).map(cloneSnapshot),
      groups: this.getGroups(),
      templates: this.getTemplates(),
      defaults: Object.fromEntries(this.defaults),
      favorites: [...this.favorites],
      recentTools: [...this.recentTools],
      keepDrawing: this.keepDrawing,
      snapMode: this.snapMode,
    };
  }

  private restoreHistoryState(state: DrawingEngineHistoryState): void {
    this.hitTestOrderCache = null;
    this.previews.clear();
    this.drawings.clear();
    for (const drawing of state.drawings) this.drawings.set(drawing.id, cloneSnapshot(drawing));
    this.groups.clear();
    for (const group of state.groups) this.groups.set(group.id, { ...group });
    this.templates.clear();
    for (const template of state.templates) this.templates.set(template.id, { ...template, style: { ...template.style }, ...(template.inputs === undefined ? {} : { inputs: cloneInputs(template.inputs) }) });
    this.defaults.clear();
    for (const [toolType, templateId] of Object.entries(state.defaults)) this.defaults.set(toolType, templateId);
    this.favorites = [...state.favorites];
    this.recentTools = [...state.recentTools];
    this.keepDrawing = state.keepDrawing;
    this.snapMode = state.snapMode;
  }

  private require(id: string): DrawingSnapshot {
    const drawing = this.drawings.get(id);
    if (drawing === undefined) throw new Error(`Unknown drawing: ${id}`);
    return drawing;
  }

  private effective(id: string): DrawingSnapshot {
    const preview = this.previews.get(id);
    if (preview !== undefined) return preview;
    return this.require(id);
  }

  private requireTool(type: string): DrawingToolDefinition {
    const tool = this.tools.get(type);
    if (tool === undefined) throw new Error(`Unknown drawing tool: ${type}`);
    return tool;
  }

  private requireGroup(id: string): DrawingGroup {
    const group = this.groups.get(id);
    if (group === undefined) throw new Error(`Unknown drawing group: ${id}`);
    return group;
  }

  private requireTemplate(id: string): DrawingTemplate {
    const template = this.templates.get(id);
    if (template === undefined) throw new Error(`Unknown drawing template: ${id}`);
    return template;
  }

  private isGroupLocked(groupId: string | null | undefined): boolean {
    let current = groupId === undefined ? null : groupId;
    const visited = new Set<string>();
    while (current !== null) {
      if (visited.has(current)) return true;
      visited.add(current);
      const group = this.groups.get(current);
      if (group === undefined) return true;
      if (group.locked) return true;
      current = group.parentId;
    }
    return false;
  }

  private isGroupVisible(groupId: string | null | undefined): boolean {
    let current = groupId === undefined ? null : groupId;
    const visited = new Set<string>();
    while (current !== null) {
      if (visited.has(current)) return false;
      visited.add(current);
      const group = this.groups.get(current);
      if (group === undefined || !group.visible) return false;
      current = group.parentId;
    }
    return true;
  }

  private installBuiltInTemplates(): void {
    const now = Date.now();
    const defaults: Array<[string, string, DrawingStyle]> = [
      ["template-trend-default", "Trend line default", { color: "#4c9ffe", lineWidth: 2 }],
      ["template-support-blue", "Support · blue", { color: "#22c55e", lineWidth: 2 }],
      ["template-resistance-red", "Resistance · red", { color: "#ef5350", lineWidth: 2 }],
      ["template-fib-classic", "Classic Fibonacci", { color: "#f6c453", lineWidth: 1, showLabels: true, levels: [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] }],
      ["template-demand-zone", "Demand zone", { color: "#22c55e", fillColor: "#22c55e", fillOpacity: 0.18, lineWidth: 1 }],
      ["template-supply-zone", "Supply zone", { color: "#ef5350", fillColor: "#ef5350", fillOpacity: 0.18, lineWidth: 1 }],
    ];
    for (const [id, name, style] of defaults) {
      const toolType = id.includes("fib") ? "fibonacci-retracement" : id.includes("zone") ? "rectangle" : "trend-line";
      this.templates.set(id, { id, name, toolType, style, createdAt: now, updatedAt: now, builtIn: true });
    }
    this.defaults.set("trend-line", "template-trend-default");
    this.defaults.set("fibonacci-retracement", "template-fib-classic");
    this.defaults.set("rectangle", "template-demand-zone");
  }

  private assertAlive(): void {
    if (this.disposed) throw new DrawingLifecycleError("Drawing engine has been disposed");
  }
}

function cloneSnapshot(snapshot: DrawingSnapshot): DrawingSnapshot {
  return {
    ...snapshot,
    points: snapshot.points.map((point) => ({ ...point })),
    style: { ...snapshot.style, ...(snapshot.style.levelStyles === undefined ? {} : { levelStyles: snapshot.style.levelStyles.map((level) => ({ ...level })) }), ...(snapshot.style.textStyle === undefined ? {} : { textStyle: { ...snapshot.style.textStyle } }) },
    ...(snapshot.inputs === undefined ? {} : { inputs: cloneInputs(snapshot.inputs) }),
    ...(snapshot.visibility === undefined ? {} : { visibility: { ...snapshot.visibility } }),
    ...(snapshot.alert === undefined ? {} : { alert: { ...snapshot.alert } }),
  };
}

function cloneInputs(inputs: Readonly<Record<string, DrawingInputValue>>): Record<string, DrawingInputValue> {
  const clone = (value: DrawingInputValue): DrawingInputValue => Array.isArray(value) ? value.map(clone) : value !== null && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key, clone(child)])) : value;
  return Object.fromEntries(Object.entries(inputs).map(([key, value]) => [key, clone(value)]));
}

function validateStyle(style: DrawingStyle): void {
  if (style.lineWidth !== undefined && (!Number.isFinite(style.lineWidth) || style.lineWidth <= 0 || style.lineWidth > 64)) throw new DrawingValidationError("Drawing line width must be between 0 and 64");
  for (const [label, value] of [["opacity", style.opacity], ["fillOpacity", style.fillOpacity]] as const) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 1)) throw new DrawingValidationError(`Drawing ${label} must be between 0 and 1`);
  }
  if (style.precision !== undefined && (!Number.isInteger(style.precision) || style.precision < 0 || style.precision > 12)) throw new DrawingValidationError("Drawing precision must be an integer between 0 and 12");
  if (style.levels !== undefined && style.levels.some((level) => !Number.isFinite(level))) throw new DrawingValidationError("Drawing levels must be finite numbers");
  if (style.levelStyles !== undefined && style.levelStyles.some((level) => !Number.isFinite(level.value) || (level.opacity !== undefined && (!Number.isFinite(level.opacity) || level.opacity < 0 || level.opacity > 1)))) throw new DrawingValidationError("Drawing level styles are invalid");
}

function validateVisibility(visibility: DrawingVisibility): void {
  if (visibility.minIntervalMs !== undefined && (!Number.isFinite(visibility.minIntervalMs) || visibility.minIntervalMs < 0)) throw new DrawingValidationError("Drawing visibility minimum interval must be non-negative");
  if (visibility.maxIntervalMs !== undefined && (!Number.isFinite(visibility.maxIntervalMs) || visibility.maxIntervalMs < 0)) throw new DrawingValidationError("Drawing visibility maximum interval must be non-negative");
  if (visibility.minIntervalMs !== undefined && visibility.maxIntervalMs !== undefined && visibility.minIntervalMs > visibility.maxIntervalMs) throw new DrawingValidationError("Drawing visibility interval range is inverted");
}

function validateAlert(alert: DrawingAlert): void {
  if (typeof alert.enabled !== "boolean") throw new DrawingValidationError("Drawing alert enabled must be boolean");
  if (alert.condition !== "crossing" && alert.condition !== "touching" && alert.condition !== "entering" && alert.condition !== "leaving") throw new DrawingValidationError("Unsupported drawing alert condition");
  if (alert.direction !== undefined && alert.direction !== "up" && alert.direction !== "down" && alert.direction !== "both") throw new DrawingValidationError("Unsupported drawing alert direction");
  if (alert.frequency !== undefined && alert.frequency !== "once" && alert.frequency !== "bar-close" && alert.frequency !== "every-time") throw new DrawingValidationError("Unsupported drawing alert frequency");
  if (alert.message !== undefined && (typeof alert.message !== "string" || alert.message.length > 500)) throw new DrawingValidationError("Drawing alert message is invalid");
}

function isWorkspaceState(value: unknown): value is DrawingWorkspaceState {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return candidate.version === 1
    && Array.isArray(candidate.groups)
    && candidate.groups.every((group) => typeof group === "object" && group !== null && typeof (group as Record<string, unknown>).id === "string" && typeof (group as Record<string, unknown>).name === "string" && ((group as Record<string, unknown>).parentId === null || typeof (group as Record<string, unknown>).parentId === "string") && typeof (group as Record<string, unknown>).visible === "boolean" && typeof (group as Record<string, unknown>).locked === "boolean" && typeof (group as Record<string, unknown>).zIndex === "number")
    && Array.isArray(candidate.templates)
    && candidate.templates.every((template) => typeof template === "object" && template !== null && typeof (template as Record<string, unknown>).id === "string" && typeof (template as Record<string, unknown>).name === "string" && typeof (template as Record<string, unknown>).toolType === "string" && typeof (template as Record<string, unknown>).style === "object" && (template as Record<string, unknown>).style !== null)
    && typeof candidate.defaults === "object" && candidate.defaults !== null
    && Array.isArray(candidate.favorites) && candidate.favorites.every((item) => typeof item === "string")
    && Array.isArray(candidate.recentTools) && candidate.recentTools.every((item) => typeof item === "string")
    && typeof candidate.keepDrawing === "boolean"
    && (candidate.snapMode === "none" || candidate.snapMode === "weak" || candidate.snapMode === "strong" || candidate.snapMode === "visible-ohlc" || candidate.snapMode === "indicator");
}

function isDocument(value: unknown): value is DrawingDocument {
  if (typeof value !== "object" || value === null || !("version" in value) || !("drawings" in value)) return false;
  return value.version === 1 && Array.isArray(value.drawings) && value.drawings.every(isSnapshot);
}

function isSnapshot(value: unknown): value is DrawingSnapshot {
  if (typeof value !== "object" || value === null) return false;
  if (!("id" in value) || !("type" in value) || !("points" in value) || !("style" in value) || !("zIndex" in value)) return false;
  const snapshot = value as Record<string, unknown>;
  return typeof snapshot.id === "string"
    && snapshot.id.length > 0
    && typeof snapshot.type === "string"
    && snapshot.type.length > 0
    && (snapshot.text === undefined || typeof snapshot.text === "string")
    && typeof snapshot.zIndex === "number"
    && Number.isFinite(snapshot.zIndex)
    && (snapshot.alert === undefined || isAlert(snapshot.alert))
    && isStyle(snapshot.style)
    && Array.isArray(snapshot.points)
    && snapshot.points.every(isPoint);
}

function isAlert(value: unknown): value is DrawingAlert {
  if (typeof value !== "object" || value === null) return false;
  const alert = value as Record<string, unknown>;
  return typeof alert.enabled === "boolean"
    && (alert.condition === "crossing" || alert.condition === "touching" || alert.condition === "entering" || alert.condition === "leaving")
    && (alert.direction === undefined || alert.direction === "up" || alert.direction === "down" || alert.direction === "both")
    && (alert.frequency === undefined || alert.frequency === "once" || alert.frequency === "bar-close" || alert.frequency === "every-time")
    && (alert.message === undefined || typeof alert.message === "string");
}

function isPoint(value: unknown): value is DrawingPoint {
  if (typeof value !== "object" || value === null || !("time" in value) || !("price" in value)) return false;
  const point = value as Record<string, unknown>;
  return typeof point.time === "number"
    && Number.isInteger(point.time)
    && point.time >= 0
    && typeof point.price === "number"
    && Number.isFinite(point.price);
}

function isStyle(value: unknown): value is DrawingStyle {
  if (typeof value !== "object" || value === null) return false;
  const style = value as Record<string, unknown>;
  return (style.color === undefined || typeof style.color === "string")
    && (style.fillColor === undefined || typeof style.fillColor === "string")
    && (style.textColor === undefined || typeof style.textColor === "string")
    && (style.lineWidth === undefined || (typeof style.lineWidth === "number" && Number.isFinite(style.lineWidth)))
    && (style.visible === undefined || typeof style.visible === "boolean")
    && (style.locked === undefined || typeof style.locked === "boolean")
    && (style.levels === undefined || (Array.isArray(style.levels) && style.levels.every((level) => typeof level === "number" && Number.isFinite(level))))
    && (style.showLabels === undefined || typeof style.showLabels === "boolean");
}
