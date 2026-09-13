import { renderNightVisionHUD, RenderNightVisionHUDOptions } from '../nightVision';

export class NightVisionProcessor {
  public renderOverlay(
    options: RenderNightVisionHUDOptions
  ): void {
    renderNightVisionHUD(options);
  }
}
