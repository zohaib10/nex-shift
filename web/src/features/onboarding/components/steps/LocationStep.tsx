"use client";

import * as React from "react";
import { MapPin, Building, Map } from "lucide-react";

export interface LocationValues {
  locationName: string;
  locationAddress: string;
  locationCity: string;
  locationState: string;
  locationZip: string;
}

export interface LocationErrors {
  locationName?: string;
  locationAddress?: string;
  locationCity?: string;
  locationState?: string;
  locationZip?: string;
}

interface LocationStepProps {
  values: LocationValues;
  errors: LocationErrors;
  /** e.g. "Central Time · from ZIP 75201"; empty until there's enough to tell. */
  timezoneLabel: string;
  onChange: (field: keyof LocationValues, value: string) => void;
}

const labelClass = "block text-[0.78rem] font-medium text-tx2 mb-[6px] tracking-[0.01em]";
const required = <span className="text-red-500">*</span>;
const errorText = (msg?: string) => msg && <div className="text-[0.72rem] text-red-500 mt-[5px]">{msg}</div>;

export function LocationStep({ values, errors, timezoneLabel, onChange }: LocationStepProps) {
  const inputBase =
    "w-full bg-bg border rounded-[10px] py-[11px] pr-[13px] pl-[38px] text-[0.88rem] text-tx outline-none transition-all duration-200 focus:ring-[3px] focus:ring-acc-brd";
  const inputNormal = `${inputBase} border-brd2 focus:border-acc`;
  const inputError = `${inputBase} border-red-500 bg-red-500/10 focus:border-red-500`;
  const plainInput = (hasError: boolean) =>
    `w-full bg-bg border rounded-[10px] py-[11px] px-[13px] text-[0.88rem] text-tx outline-none transition-all duration-200 focus:ring-[3px] focus:ring-acc-brd ${
      hasError ? "border-red-500 bg-red-500/10 focus:border-red-500" : "border-brd2 focus:border-acc"
    }`;

  const showTimezone = timezoneLabel.length > 0;

  return (
    <div className="space-y-[16px]">
      <div>
        <label className={labelClass}>Location name {required}</label>
        <div className="relative">
          <Building className="absolute left-[13px] top-1/2 -translate-y-1/2 w-[16px] h-[16px] text-tx3" />
          <input
            type="text"
            placeholder="e.g. Main Clinic"
            value={values.locationName}
            onChange={(e) => onChange("locationName", e.target.value)}
            className={errors.locationName ? inputError : inputNormal}
          />
        </div>
        {errorText(errors.locationName)}
      </div>

      <div>
        <label className={labelClass}>Street address {required}</label>
        <div className="relative">
          <MapPin className="absolute left-[13px] top-1/2 -translate-y-1/2 w-[16px] h-[16px] text-tx3" />
          <input
            type="text"
            placeholder="123 Main St"
            autoComplete="street-address"
            value={values.locationAddress}
            onChange={(e) => onChange("locationAddress", e.target.value)}
            className={errors.locationAddress ? inputError : inputNormal}
          />
        </div>
        {errorText(errors.locationAddress)}
      </div>

      <div className="grid grid-cols-[1fr_72px_96px] gap-[10px]">
        <div>
          <label className={labelClass}>City {required}</label>
          <div className="relative">
            <Map className="absolute left-[13px] top-1/2 -translate-y-1/2 w-[16px] h-[16px] text-tx3" />
            <input
              type="text"
              placeholder="Berkeley"
              autoComplete="address-level2"
              value={values.locationCity}
              onChange={(e) => onChange("locationCity", e.target.value)}
              className={errors.locationCity ? inputError : inputNormal}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>State {required}</label>
          <input
            type="text"
            placeholder="CA"
            maxLength={2}
            autoComplete="address-level1"
            value={values.locationState}
            onChange={(e) => onChange("locationState", e.target.value.toUpperCase())}
            className={`${plainInput(!!errors.locationState)} uppercase`}
          />
        </div>
        <div>
          <label className={labelClass}>ZIP {required}</label>
          <input
            type="text"
            inputMode="numeric"
            placeholder="94704"
            maxLength={5}
            autoComplete="postal-code"
            value={values.locationZip}
            onChange={(e) => onChange("locationZip", e.target.value.replace(/\D/g, ""))}
            className={`${plainInput(!!errors.locationZip)} tabular-nums`}
          />
        </div>
      </div>
      {errorText(errors.locationCity || errors.locationState || errors.locationZip)}

      {/* Timezone indicator — animated */}
      <div
        className="overflow-hidden transition-all duration-300 ease-in-out"
        style={{ maxHeight: showTimezone ? "48px" : "0px", opacity: showTimezone ? 1 : 0 }}
      >
        <div className="flex items-center gap-[8px] py-[8px] px-[12px] bg-acc-bg border border-acc-brd rounded-[8px]">
          <div className="w-[6px] h-[6px] rounded-full bg-acc shrink-0" />
          <span className="text-[0.78rem] text-acc font-medium">Time zone: {timezoneLabel}</span>
        </div>
      </div>
    </div>
  );
}
