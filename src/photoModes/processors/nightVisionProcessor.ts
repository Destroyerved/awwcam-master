import { renderNightVisionHUD, NightVisionHUDOptions } from '../nightVision';

export class NightVisionProcessor {
  public renderOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    options?: NightVisionHUDOptions
  ): void {
    renderNightVisionHUD(ctx, width, height, options);
  }
}
