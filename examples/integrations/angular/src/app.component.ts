import { ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, AfterViewInit, ViewChild, inject, signal } from "@angular/core";
import { createChart, type Candle, type Chart } from "openkline";

@Component({
  selector: "ok-root",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main><h1>Angular integration</h1><nav aria-label="Chart actions"><button type="button" (click)="addIndicator()">Add SMA</button><button type="button" (click)="startDrawing()">Start trend line</button><button type="button" (click)="toggleTheme()">Switch theme</button><button type="button" (click)="resizeNote()">Resize note</button></nav><div #chartHost class="chart"></div><p role="status">{{ status() }}</p></main>`,
  styles: [`:host { display:block; min-height:100vh; color:#edf2f7; background:#10151b; font:14px/1.5 system-ui,sans-serif; } main { max-width:1200px; margin:auto; padding:20px; } nav { display:flex; flex-wrap:wrap; gap:8px; margin-block:12px; } button { min-height:40px; padding-inline:12px; color:inherit; background:#1b2530; border:1px solid #536171; border-radius:5px; } .chart { height:520px; min-height:280px; width:100%; border:1px solid #3c4653; } p[role=status] { min-height:24px; color:#b8c5d3; }`],
})
export class AppComponent implements AfterViewInit, OnDestroy {
  @ViewChild("chartHost", { static: true }) private readonly chartHost!: ElementRef<HTMLDivElement>;
  private readonly zone = inject(NgZone);
  private chart: Chart | null = null;
  private timer = 0;
  private unsubscribe: (() => void) | null = null;
  private sequence = 0;
  private theme: "dark" | "light" = "dark";
  public readonly status = signal("Ready · deterministic local data");
  private readonly candles: Candle[] = Array.from({ length: 96 }, (_, index) => {
    const close = 58 + Math.sin(index / 8) * 4 + index * .04;
    return { time: Date.UTC(2026, 0, 7) + index * 60_000, open: close - .2, high: close + .8, low: close - .7, close, volume: 420 + index * 2 };
  });

  public ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      const instance = createChart(this.chartHost.nativeElement, { autoSize: true, theme: this.theme });
      this.chart = instance;
      instance.setData(this.candles);
      instance.addIndicator("SMA", { id: "angular-sma", parameters: { period: 10 } });
      this.unsubscribe = instance.subscribe("crosshairMove", ({ time }) => {
        if (time === null) return;
        this.zone.run(() => { this.status.set(`Crosshair ${new Date(time).toISOString()}`); });
      });
      this.timer = window.setInterval(() => {
        const last = this.candles.at(-1);
        if (this.chart !== instance || last === undefined) return;
        const close = last.close + Math.cos(++this.sequence / 4) * .1;
        const next = { ...last, open: last.close, close, high: Math.max(last.high, close), low: Math.min(last.low, close), volume: (last.volume ?? 0) + 1 };
        this.candles[this.candles.length - 1] = next;
        instance.update(next);
        this.zone.run(() => { this.status.set(`Local update ${this.sequence} · ${close.toFixed(2)}`); });
      }, 1200);
    });
  }

  public addIndicator(): void { this.zone.runOutsideAngular(() => this.chart?.addIndicator("SMA", { id: `angular-sma-${Date.now()}`, parameters: { period: 10 } })); }
  public startDrawing(): void { this.zone.runOutsideAngular(() => this.chart?.startDrawing("trend-line")); }
  public toggleTheme(): void { this.theme = this.theme === "dark" ? "light" : "dark"; this.chart?.setOptions({ theme: this.theme }); }
  public resizeNote(): void { this.status.set("The chart observes its container size."); }
  public ngOnDestroy(): void { clearInterval(this.timer); this.unsubscribe?.(); this.chart?.destroy(); this.chart = null; }
}
