export type DistrictCohortId = "youth_0_19_insulin_only" | "insulin_only_all";
export type DeviceCategoryId = "cgm_sensor" | "cgm_transmitter_receiver" | "insulin_pump";

export interface DistrictUrlState {
  district: string;
  cohort: DistrictCohortId;
  region: string;
}

export interface DeviceFilterUrlState {
  sensor: string;
  indication: string;
  category: DeviceCategoryId | "";
}

export function decodeDistrictUrlParams(
  searchOrParams: string | URLSearchParams,
  options?: {
    validDistricts?: ReadonlySet<string> | null;
    validRegions?: ReadonlySet<string> | null;
  }
): DistrictUrlState;

export function encodeDistrictUrlParams(
  params: URLSearchParams,
  state?: {
    district?: string;
    cohort?: string;
    region?: string;
    locale?: "cs" | "en";
    validDistricts?: ReadonlySet<string> | null;
    validRegions?: ReadonlySet<string> | null;
    includeDefaultCohort?: boolean;
  }
): void;

export function buildDistrictShareUrl(
  baseHref: string,
  state?: {
    district?: string;
    cohort?: string;
    region?: string;
    locale?: "cs" | "en";
    validDistricts?: ReadonlySet<string> | null;
    validRegions?: ReadonlySet<string> | null;
    includeDefaultCohort?: boolean;
  }
): string;

export function decodeDeviceFilterUrlParams(
  searchOrParams: string | URLSearchParams,
  options?: { validSensors?: ReadonlySet<string> | null }
): DeviceFilterUrlState;

export interface CalculatorInputState {
  wearDays: number | null;
  transmitter: string;
  transmitterCount: number | null;
}

export function decodeCalculatorInputParams(
  searchOrParams: string | URLSearchParams
): CalculatorInputState;

export function encodeCalculatorInputParams(
  params: URLSearchParams,
  state?: Partial<CalculatorInputState> & { locale?: "cs" | "en" }
): void;

export function encodeDeviceFilterUrlParams(
  params: URLSearchParams,
  state?: {
    sensor?: string;
    indication?: string;
    category?: string;
    locale?: "cs" | "en";
    validSensors?: ReadonlySet<string> | null;
    includeDefaultIndication?: boolean;
  }
): void;

export function buildCalculatorShareUrl(
  baseHref: string,
  state?: Partial<CalculatorInputState> & {
    sensor?: string;
    indication?: string;
    category?: string;
    locale?: "cs" | "en";
    validSensors?: ReadonlySet<string> | null;
  }
): string;

export function translateSearchParamsForLang(search: string, targetLang: "cs" | "en"): string;
export function localizeLangSwitchHref(
  rawHref: string | null,
  currentSearch: string,
  targetLang: string | null
): string | null;
export function syncLangSwitchLinks(root?: any, search?: string): void;
export function relinkSvgPaintRefs(root?: any): void;
export function replacePageUrl(mutate: (params: URLSearchParams) => void): void;
