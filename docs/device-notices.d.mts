export interface DeviceNotice {
  label: string;
  text: string;
  links: { href: string; label: string }[];
}

export function deviceNotice(
  code: string | null | undefined,
  locale?: "cs" | "en"
): DeviceNotice | null;

export function deviceNoticeNode(
  code: string | null | undefined,
  locale?: "cs" | "en",
  options?: { open?: boolean }
): HTMLElement | null;
