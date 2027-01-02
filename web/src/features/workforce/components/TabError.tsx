import { AlertTriangle } from "lucide-react";

/** The tab couldn't load: a plain message and Try again (never the server's error text). */
export function TabError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <div className="bg-surf border border-brd rounded-[12px] py-[48px] px-[20px] flex flex-col items-center text-center" role="alert">
      <AlertTriangle className="w-[22px] h-[22px] text-amb mb-[10px]" aria-hidden="true" />
      <p className="text-[0.88rem] font-[600] text-tx">Analytics couldn’t be loaded</p>
      <p className="text-[0.76rem] text-tx2 mt-[4px]">Check your connection and try again.</p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="mt-[14px] h-[34px] px-[14px] rounded-[8px] border border-brd2 text-[0.8rem] font-medium text-tx hover:bg-surf2 bg-transparent cursor-pointer disabled:opacity-60"
      >
        {retrying ? "Trying…" : "Try again"}
      </button>
    </div>
  );
}
