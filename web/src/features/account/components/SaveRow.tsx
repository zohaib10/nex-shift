import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

/** Save button for a Settings form, with "Saved" after it works and the API's message if it doesn't. */
export function SaveRow({ saving, saved, error, disabled }: { saving: boolean; saved: boolean; error: string | null; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-[12px] pt-[4px]">
      <Button type="submit" disabled={saving || disabled} aria-busy={saving} className="disabled:opacity-60 disabled:cursor-not-allowed">
        {saving && <Loader2 className="w-[14px] h-[14px] animate-spin" />}
        {saving ? "Saving…" : "Save changes"}
      </Button>
      {saved && !saving && (
        <span className="flex items-center gap-[5px] text-[0.75rem] text-acc">
          <Check className="w-[14px] h-[14px]" /> Saved
        </span>
      )}
      {error && <span className="text-[0.75rem] text-red-500">{error}</span>}
    </div>
  );
}
