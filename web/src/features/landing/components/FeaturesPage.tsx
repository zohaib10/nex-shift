import Link from "next/link";
import { FEATURE_GROUPS } from "../utils/content";
import { FeatureDetail } from "./FeatureDetail";
import { MarketingPage } from "./MarketingPage";
import { PageIntro } from "./PageIntro";

/** /features: everything NexShift does, one area at a time. */
export function FeaturesPage() {
  return (
    <MarketingPage>
      <PageIntro eyebrow="Features" title={<>Everything to staff a clinic,<br />in one place.</>}>
        Scheduling, time off, availability, locations and your team, on the web and on the phone, with an assistant that can do the busywork for you.
      </PageIntro>
      <nav aria-label="Feature areas" className="max-w-[1160px] mx-auto px-6 md:px-[52px]">
        <ul className="flex flex-wrap justify-center gap-[8px] list-none">
          {FEATURE_GROUPS.map((g) => (
            <li key={g.id}>
              <Link href={`#${g.id}`} className="block px-[14px] py-[6px] rounded-full border border-brd2 text-tx2 text-[0.8rem] font-medium transition-colors duration-200 hover:text-tx hover:bg-surf2">
                {g.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="max-w-[1160px] mx-auto px-6 md:px-[52px] pb-12 md:pb-[72px]">
        {FEATURE_GROUPS.map((g) => <FeatureDetail key={g.id} group={g} />)}
      </div>
    </MarketingPage>
  );
}
