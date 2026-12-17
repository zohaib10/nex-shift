import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import api, { type ApiError } from "@/lib/api";
import { track } from "@/lib/analytics";
import { isOrgAdmin, type LocationRole, type OrgRole } from "@/lib/roles";
import type { WeeklyWindow } from "@/lib/weekly-hours/draft";

/** Mirrors web/src/context/OrgContext.tsx's types. */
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
  /** Set at onboarding, editable by owners and admins (Organization settings). */
  type?: string;
  typeOther?: string | null;
  /** +15551234567 */
  phone?: string | null;
  website?: string | null;
  role: OrgRole;
  locations: OrgLocation[];
}

interface OrgValue {
  orgs: UserOrg[];
  activeOrg: UserOrg | null;
  /** null = all locations. Always set for someone at a single location. */
  activeLocId: string | null;
  setActiveOrgId: (id: string) => void;
  setActiveLocId: (id: string | null) => void;
  isLoading: boolean;
  error: ApiError | null;
  /** False when the user belongs to only one location (and isn't an admin). */
  showAllLocations: boolean;
}

const OrgContext = React.createContext<OrgValue | null>(null);
const ORG_KEY = "nexshift.activeOrg";
const LOC_KEY = "nexshift.activeLoc";

/** The signed-in user's organizations and which org and location they're looking at (remembered on the device). */
export function OrgProvider({ children }: { children: React.ReactNode }) {
  const { data: orgs = [], isLoading, error } = useQuery<UserOrg[], ApiError>({
    queryKey: ["orgs"],
    queryFn: async () => (await api.get("/organizations/mine")).data,
  });
  const [activeOrgId, setOrgState] = React.useState<string | null>(null);
  const [activeLocId, setLocState] = React.useState<string | null>(null);

  React.useEffect(() => {
    void AsyncStorage.multiGet([ORG_KEY, LOC_KEY]).then(([[, org], [, loc]]) => {
      setOrgState(org);
      setLocState(loc);
    });
  }, []);

  const setActiveOrgId = React.useCallback((id: string) => {
    setOrgState(id);
    setLocState(null);
    void AsyncStorage.setItem(ORG_KEY, id);
    void AsyncStorage.removeItem(LOC_KEY);
    track("ORGANIZATION_SWITCHED", { organizationId: id });
  }, []);

  const setActiveLocId = React.useCallback((id: string | null) => {
    setLocState(id);
    void (id ? AsyncStorage.setItem(LOC_KEY, id) : AsyncStorage.removeItem(LOC_KEY));
    // The server finds the location's organization (and checks it's theirs).
    track("LOCATION_SWITCHED", { locationId: id, metadata: { view: id ? "location" : "all" } });
  }, []);

  const activeOrg = orgs.find((o) => o.id === activeOrgId) ?? orgs[0] ?? null;
  const onlyLocationId =
    activeOrg && !isOrgAdmin(activeOrg.role) && activeOrg.locations.length === 1 ? activeOrg.locations[0].id : null;
  // A remembered location that's gone (or from another org) falls back to all.
  const known = activeOrg?.locations.some((l) => l.id === activeLocId) ? activeLocId : null;

  return (
    <OrgContext.Provider
      value={{
        orgs,
        activeOrg,
        activeLocId: onlyLocationId ?? known,
        setActiveOrgId,
        setActiveLocId,
        isLoading,
        error: error ?? null,
        showAllLocations: !onlyLocationId,
      }}
    >
      {children}
    </OrgContext.Provider>
  );
}

export function useOrg(): OrgValue {
  const ctx = React.useContext(OrgContext);
  if (!ctx) throw new Error("useOrg must be used inside OrgProvider");
  return ctx;
}
