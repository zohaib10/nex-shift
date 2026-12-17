"use client";

import * as React from "react";
import { Building, Check, Clock, Loader2, Map, MapPin, Plus } from "lucide-react";
import api from "@/lib/api";
import { SlidePanel } from "@/components/ui/SlidePanel";
import type { OrgLocation } from "@/context/OrgContext";
import { timezoneErrorMessage, timezoneHint, useTimezone } from "@/features/onboarding/hooks/useTimezone";

const inputBase =
  "w-full bg-bg border rounded-[10px] py-[10px] pr-[13px] pl-[38px] text-[0.88rem] text-tx outline-none transition-all duration-200 focus:ring-[3px] focus:ring-acc-brd";
const inputNormal = `${inputBase} border-brd2 focus:border-acc`;
const inputError = `${inputBase} border-red-500 bg-red-500/10 focus:border-red-500`;
const plainInput = (hasError: boolean) =>
  `w-full bg-bg border rounded-[10px] py-[10px] px-[13px] text-[0.88rem] text-tx outline-none transition-all duration-200 focus:ring-[3px] focus:ring-acc-brd ${hasError ? "border-red-500 bg-red-500/10" : "border-brd2 focus:border-acc"}`;

export type SavedLocation = Omit<OrgLocation, "role">;

/** Add a location, or edit one when `location` is given. Either way the backend sets its timezone from the address. */
export function LocationPanel({
  open,
  onClose,
  onSaved,
  orgId,
  location,
  onEditHours,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (loc: SavedLocation) => void;
  orgId: string | null;
  /** The location being edited; omit to add a new one. */
  location?: OrgLocation | null;
  /** Editing only: close this and open the opening-hours panel. */
  onEditHours?: () => void;
}) {
  const editing = !!location;
  const [name, setName] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [city, setCity] = React.useState("");
  const [state, setState] = React.useState("");
  const [zip, setZip] = React.useState("");
  const [addressError, setAddressError] = React.useState("");
  const [cityError, setCityError] = React.useState("");
  const [nameError, setNameError] = React.useState("");
  const [stateError, setStateError] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [apiError, setApiError] = React.useState("");

  const { data: tzData, error: tzError } = useTimezone(state, city, zip);
  // The backend rejects an unknown state or a ZIP from another state.
  const tzProblem = timezoneErrorMessage(tzError);
  const tzHint = tzProblem ? "" : timezoneHint(tzData, zip);
  // One message under State + ZIP; it belongs to whichever field is wrong.
  const stateValid = /^[A-Za-z]{2}$/.test(state);

  React.useEffect(() => {
    if (open) {
      setName(location?.name ?? ""); setAddress(location?.address ?? ""); setCity(location?.city ?? "");
      setState(location?.state ?? ""); setZip(location?.zip ?? "");
      setNameError(""); setAddressError(""); setCityError(""); setStateError(""); setApiError("");
    }
  }, [open, location]);

  async function handleSave() {
    let valid = true;
    if (!name.trim()) { setNameError("Location name is required"); valid = false; }
    else setNameError("");
    // The full address is required: the backend sets the timezone from the ZIP.
    if (!address.trim()) { setAddressError("Street address is required"); valid = false; } else setAddressError("");
    if (!city.trim()) { setCityError("City is required"); valid = false; } else setCityError("");
    if (!/^[A-Za-z]{2}$/.test(state)) {
      setStateError("Enter a 2-letter state"); valid = false;
    } else if (!/^\d{5}$/.test(zip)) {
      setStateError("Enter a 5-digit ZIP"); valid = false;
    } else if (tzProblem) {
      setStateError(tzProblem); valid = false;
    } else setStateError("");
    if (!valid || !orgId) return;

    setSaving(true);
    setApiError("");
    try {
      const body = { name: name.trim(), address: address.trim(), city: city.trim(), state: state.toUpperCase(), zip };
      const { data } = location
        ? await api.patch<SavedLocation>(`/organizations/${orgId}/locations/${location.id}`, body)
        : await api.post<SavedLocation>(`/organizations/${orgId}/locations`, body);
      onSaved(data);
      onClose();
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
      setApiError((Array.isArray(msg) ? msg[0] : msg) || "Couldn't save the location. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SlidePanel open={open} onClose={onClose} title={editing ? "Edit Location" : "Add Location"}>
      <div className="flex-1 overflow-y-auto p-[18px] space-y-[16px]">
        {editing && !location?.timezone && (
          <p className="text-[0.78rem] text-[#FFB000] bg-[rgba(255,176,0,0.1)] border border-[rgba(255,176,0,0.3)] rounded-[8px] py-[8px] px-[12px]">
            This location has no time zone yet. Add its address so shift times and emails show the clinic&apos;s local time.
          </p>
        )}
        <div>
          <label className="block text-[0.78rem] font-[500] text-tx2 mb-[6px]">
            Location name <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Building className="absolute left-[13px] top-1/2 -translate-y-1/2 w-[15px] h-[15px] text-tx3" strokeWidth={2} />
            <input
              type="text"
              placeholder="e.g. Main Clinic"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={nameError ? inputError : inputNormal}
            />
          </div>
          {nameError && <p className="text-[0.72rem] text-red-500 mt-[5px]">{nameError}</p>}
        </div>

        <div>
          <label className="block text-[0.78rem] font-[500] text-tx2 mb-[6px]">
            Street address <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <MapPin className="absolute left-[13px] top-1/2 -translate-y-1/2 w-[15px] h-[15px] text-tx3" strokeWidth={2} />
            <input
              type="text"
              placeholder="123 Main St"
              autoComplete="street-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={addressError ? inputError : inputNormal}
            />
          </div>
          {addressError && <p className="text-[0.72rem] text-red-500 mt-[5px]">{addressError}</p>}
        </div>

        <div>
          <label className="block text-[0.78rem] font-[500] text-tx2 mb-[6px]">
            City <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Map className="absolute left-[13px] top-1/2 -translate-y-1/2 w-[15px] h-[15px] text-tx3" strokeWidth={2} />
            <input
              type="text"
              placeholder="San Francisco"
              autoComplete="address-level2"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={cityError ? inputError : inputNormal}
            />
          </div>
          {cityError && <p className="text-[0.72rem] text-red-500 mt-[5px]">{cityError}</p>}
        </div>

        <div>
          <div className="grid grid-cols-2 gap-[12px]">
            <div>
              <label className="block text-[0.78rem] font-[500] text-tx2 mb-[6px]">State <span className="text-red-500">*</span></label>
              <input
                type="text"
                placeholder="CA"
                maxLength={2}
                autoComplete="address-level1"
                value={state}
                onChange={(e) => setState(e.target.value.toUpperCase())}
                className={`${plainInput(!!stateError && !stateValid)} uppercase`}
              />
            </div>
            <div>
              <label className="block text-[0.78rem] font-[500] text-tx2 mb-[6px]">ZIP <span className="text-red-500">*</span></label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="94103"
                maxLength={5}
                autoComplete="postal-code"
                value={zip}
                onChange={(e) => setZip(e.target.value.replace(/\D/g, ""))}
                className={`${plainInput(!!stateError && stateValid)} tabular-nums`}
              />
            </div>
          </div>
          {stateError && <p className="text-[0.72rem] text-red-500 mt-[5px]">{stateError}</p>}
        </div>

        {/* Timezone indicator */}
        <div
          className="overflow-hidden transition-all duration-300"
          style={{ maxHeight: tzHint ? "48px" : "0px", opacity: tzHint ? 1 : 0 }}
        >
          <div className="flex items-center gap-[8px] py-[8px] px-[12px] bg-acc-bg border border-acc-brd rounded-[8px]">
            <div className="w-[6px] h-[6px] rounded-full bg-acc shrink-0" />
            <span className="text-[0.78rem] text-acc font-[500]">Time zone: {tzHint}</span>
          </div>
        </div>

        {editing && onEditHours && (
          <div className="flex items-center gap-[10px] py-[10px] px-[12px] border border-brd2 rounded-[10px]">
            <Clock className="w-[15px] h-[15px] text-tx3 shrink-0" strokeWidth={2} />
            <div className="flex-1 min-w-0">
              <div className="text-[0.8rem] font-[500] text-tx">Opening hours</div>
              <div className="text-[0.72rem] text-tx3">
                {location?.hours?.length
                  ? `Open ${new Set(location.hours.map((h) => h.weekday)).size} days a week`
                  : "Not set: needed to spot coverage gaps"}
              </div>
            </div>
            <button type="button" onClick={onEditHours} className="text-[0.76rem] font-[600] text-acc bg-transparent border-none cursor-pointer hover:opacity-75">
              {location?.hours?.length ? "Edit" : "Set hours"}
            </button>
          </div>
        )}

        {apiError && <p className="text-[0.78rem] text-red-500">{apiError}</p>}
      </div>

      <div className="p-[14px_18px] border-t border-brd shrink-0">
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full h-[42px] rounded-[10px] bg-acc text-[#07090E] text-[0.88rem] font-[600] flex items-center justify-center gap-[6px] hover:opacity-85 transition-opacity disabled:opacity-60 cursor-pointer border-none"
        >
          {saving ? (
            <Loader2 className="w-[15px] h-[15px] animate-spin" strokeWidth={2} />
          ) : (
            <>
              {editing ? <Check className="w-[14px] h-[14px]" strokeWidth={2.5} /> : <Plus className="w-[14px] h-[14px]" strokeWidth={2.5} />}
              {editing ? "Save Changes" : "Save Location"}
            </>
          )}
        </button>
      </div>
    </SlidePanel>
  );
}
