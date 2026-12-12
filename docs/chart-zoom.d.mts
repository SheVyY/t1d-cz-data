export const ZOOM_LAYOUT_WIDTH: number;
export const ZOOM_MIN_LAYOUT: number;
export const ZOOM_MAX_SCALE: number;
export type ZoomSize = { width: number; height: number };
export function zoomLayoutWidth(availableWidth: number): number;
export function zoomScale(natural: ZoomSize | null, available: ZoomSize | null): number;
export function initChartZoom(
  root: any,
  opts?: {
    isEn?: boolean;
    render?: (mount: any, id: string, readoutAnchor: any, layoutWidth: number) => Promise<any>;
    fetchJson?: (url: string) => Promise<any>;
  }
): { refresh(): Promise<void> };
