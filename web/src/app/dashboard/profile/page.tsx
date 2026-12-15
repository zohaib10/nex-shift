import { redirect } from "next/navigation";

// Account settings moved into Settings; keep old links working.
export default function ProfilePage() {
  redirect("/dashboard/settings");
}
