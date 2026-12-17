"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "@/lib/api";
import { track } from "@/lib/analytics";
import { isOrgAdmin, type LocationRole, type OrgRole } from "@/lib/roles";
import type { WeeklyWindow } from "@/lib/weekly-hours/draft";

export interface OrgLocation {
  id: string;
  name: string;
  /** The user's role here. Admins and owners are managers everywhere. */
  role: LocationRole;
  /** IANA timezone; shifts here are shown in it. Missing on older locations without an address. */
  timezone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  /** Weekly opening hours in its timezone. Empty = not set yet. */
  hours?: WeeklyWindow[];
}

export interface UserOrg {
  id: string;
  name: string;
  /** Set at onboarding, editable by owners and admins in Settings. */
  type?: string;
  typeOther?: string | null;
  /** +15551234567 */
  phone?: string | null;
  website?: string | null;
  role: OrgRole;
  /** Admins see every location; members only the ones they belong to. */
  locations: OrgLocation[];
}

interface OrgContextValue {
  orgs: UserOrg[];
  activeOrg: UserOrg | null;
  activeLocId: string | null;
  setActiveOrgId: (id: string) => void;
  setActiveLocId: (id: string | null) => void;
  addOrg: (org: UserOrg) => void;
  addLocationToOrg: (orgId: string, loc: OrgLocation) => void;
  /** After an edit: replaces the location's fields, keeping the user's role there. */
  updateLocationInOrg: (orgId: string, loc: Omit<OrgLocation, "role">) => void;
  /** After editing the organization's details in Settings. */
  updateOrgDetails: (orgId: string, details: Pick<UserOrg, "name" | "type" | "typeOther" | "phone" | "website">) => void;
  /** After an ownership transfer: the user's new role in that org. */
  setOrgRole: (orgId: string, role: OrgRole) => void;
  /** After deleting an org: drops it and switches to the next one, if any. */
  removeOrg: (orgId: string) => void;
  isLoading: boolean;
  /** False when the user belongs to only one location (and isn't an admin). */
  showAllLocations: boolean;
}

const OrgContext = createContext<OrgContextValue | null>(null);

/** Reopen this org after a full-page round trip (e.g. confirming with Google); OrgProvider picks it up once. */
export function keepActiveOrgAcrossReload(orgId: string) {
  try { sessionStorage.setItem("rosta_pending_org", orgId); } catch {}
}

export function OrgProvider({ children }: { children: React.ReactNode }) {
  const [orgs, setOrgs] = useState<UserOrg[]>([]);
  const [activeOrgId, setActiveOrgIdState] = useState<string | null>(null);
  const [activeLocId, setActiveLocId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    api.get(`/organizations/mine`)
      .then((res) => {
        const fetched: UserOrg[] = res.data;
        setOrgs(fetched);
        if (fetched.length > 0) {
          const pending = sessionStorage.getItem("rosta_pending_org");
          if (pending && fetched.find((o) => o.id === pending)) {
            sessionStorage.removeItem("rosta_pending_org");
            setActiveOrgIdState(pending);
          } else {
            setActiveOrgIdState(fetched[0].id);
          }
        }
      })
      .catch(() => {/* silently fall through — container handles empty state */})
      .finally(() => setIsLoading(false));
  }, []);

  const setActiveOrgId = useCallback((id: string) => {
    setActiveOrgIdState(id);
    setActiveLocId(null); // reset location whenever org changes
    track("ORGANIZATION_SWITCHED", { organizationId: id });
  }, []);

  /** The person picking a location (or all locations) in the switcher. */
  const pickLocation = useCallback(
    (id: string | null) => {
      setActiveLocId(id);
      track("LOCATION_SWITCHED", { organizationId: activeOrgId, locationId: id, metadata: { view: id ? "location" : "all" } });
    },
    [activeOrgId]
  );

  const addOrg = useCallback((org: UserOrg) => {
    setOrgs((prev) => [...prev, org]);
    setActiveOrgIdState(org.id);
    setActiveLocId(null);
  }, []);

  const addLocationToOrg = useCallback((orgId: string, loc: OrgLocation) => {
    setOrgs((prev) =>
      prev.map((o) =>
        o.id === orgId ? { ...o, locations: [...o.locations, loc] } : o
      )
    );
  }, []);

  const updateLocationInOrg = useCallback((orgId: string, loc: Omit<OrgLocation, "role">) => {
    setOrgs((prev) =>
      prev.map((o) =>
        o.id === orgId
          ? { ...o, locations: o.locations.map((l) => (l.id === loc.id ? { ...l, ...loc } : l)) }
          : o
      )
    );
  }, []);

  const updateOrgDetails = useCallback(
    (orgId: string, details: Pick<UserOrg, "name" | "type" | "typeOther" | "phone" | "website">) => {
      setOrgs((prev) => prev.map((o) => (o.id === orgId ? { ...o, ...details } : o)));
    },
    []
  );

  const setOrgRole = useCallback((orgId: string, role: OrgRole) => {
    setOrgs((prev) => prev.map((o) => (o.id === orgId ? { ...o, role } : o)));
  }, []);

  const removeOrg = useCallback((orgId: string) => {
    setOrgs((prev) => {
      const rest = prev.filter((o) => o.id !== orgId);
      setActiveOrgIdState((active) => (active === orgId ? rest[0]?.id ?? null : active));
      return rest;
    });
    setActiveLocId(null);
  }, []);

  const activeOrg = orgs.find((o) => o.id === activeOrgId) ?? null;

  // Staff or managers at a single location have no "All Locations" view:
  // that one location is always the selected one.
  const onlyLocationId =
    activeOrg && !isOrgAdmin(activeOrg.role) && activeOrg.locations.length === 1
      ? activeOrg.locations[0].id
      : null;
  const showAllLocations = !onlyLocationId;
  const effectiveLocId = onlyLocationId ?? activeLocId;

  return (
    <OrgContext.Provider
      value={{
        orgs,
        activeOrg,
        activeLocId: effectiveLocId,
        setActiveOrgId,
        setActiveLocId: pickLocation,
        addOrg,
        addLocationToOrg,
        updateLocationInOrg,
        updateOrgDetails,
        setOrgRole,
        removeOrg,
        isLoading,
        showAllLocations,
      }}
    >
      {children}
    </OrgContext.Provider>
  );
}

export function useOrg(): OrgContextValue {
  const ctx = useContext(OrgContext);
  if (!ctx) throw new Error("useOrg must be used inside OrgProvider");
  return ctx;
}
