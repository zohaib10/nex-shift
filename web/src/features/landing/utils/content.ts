import type { LucideIcon } from "lucide-react";
import { BarChart3, Bell, Building2, Calendar, CalendarClock, Repeat, Smartphone, Sparkles, Users } from "lucide-react";

/**
 * What the marketing pages say NexShift does. Every line here must be true of
 * the product today: check the code before adding a claim, and take it out
 * when a feature changes. No invented numbers, customers or certifications.
 */

export interface FeatureGroup {
  id: string;
  icon: LucideIcon;
  title: string;
  /** One line for the homepage card. */
  summary: string;
  /** What it does, for the Features page. */
  points: string[];
}

export const FEATURE_GROUPS: FeatureGroup[] = [
  {
    id: "scheduling",
    icon: Calendar,
    title: "Scheduling",
    summary: "Build each location's week as drafts, then publish when it's ready. NexShift stops double-booking before it happens.",
    points: [
      "A week-at-a-glance grid, and a one-day view on phones",
      "Shifts stay as drafts until you publish them, so staff never see a half-built schedule",
      "Won't book someone into two overlapping shifts, or into a position they aren't set up for",
      "Flags shifts that fall outside someone's availability or on a day they've asked off",
      "Leave a shift open and fill it later; mark no-shows after the fact",
      "Shown in each location's own time zone",
    ],
  },
  {
    id: "requests",
    icon: Repeat,
    title: "Time off & swaps",
    summary: "Staff ask for time off, a different time, or a swap with a coworker. Managers approve in one tap.",
    points: [
      "Three kinds of request: time off, a time change, or a swap",
      "Swaps go to the coworker first, then to a manager",
      "Approving does the work: time off opens the shift, a swap trades the assignees",
      "Staff can accept or decline shifts they're given",
    ],
  },
  {
    id: "availability",
    icon: CalendarClock,
    title: "Availability",
    summary: "Everyone sets the hours they can work and the days they need off, so schedules start from what's possible.",
    points: [
      "Weekly hours for each day, with up to three windows a day (say, mornings and evenings)",
      "Days off, added ahead of time",
      "Managers see conflicts right on the schedule",
    ],
  },
  {
    id: "locations",
    icon: Building2,
    title: "Locations & coverage",
    summary: "Run one clinic or many from one account, each with its own hours and team. See where nobody's on shift.",
    points: [
      "As many locations as you need, each with its address, time zone and opening hours",
      "Coverage gaps: open hours in the coming week with nobody on a published shift",
      "Switch between locations in a click",
    ],
  },
  {
    id: "team",
    icon: Users,
    title: "Team & access",
    summary: "Invite people by email as staff, managers or admins. Each sees only what their role allows.",
    points: [
      "Positions for the roles you staff (RN, Medical Assistant, Front Desk…), started for your type of practice",
      "Owner, admin, manager and staff access, set per location",
      "A history of every invitation: who was invited, by whom, and whether they joined",
    ],
  },
  {
    id: "analytics",
    icon: BarChart3,
    title: "Analytics",
    summary: "See scheduled hours, coverage, open shifts and request trends over any period, for one location or all of yours.",
    points: [
      "Scheduled hours over time, compared with the period before",
      "Coverage of your opening hours, and a weekday-by-hour map of recurring gaps",
      "Workload by person and position, with a flag for weeks over 40 scheduled hours",
      "Time off, time change and swap requests: volume, approval rate and decision time",
      "Export tables to CSV",
    ],
  },
  {
    id: "notifications",
    icon: Bell,
    title: "Notifications",
    summary: "Email and push notifications the moment a schedule is published, a shift changes or a request is answered.",
    points: [
      "Email for every schedule and request change",
      "Push notifications in the phone app",
      "People choose which push notifications they get",
    ],
  },
  {
    id: "nia",
    icon: Sparkles,
    title: "Nia, your assistant",
    summary: "Ask Nia who's working, what's uncovered or what's waiting on you, by typing or talking. She can make changes too, once you confirm.",
    points: [
      "Answers from your own schedule, team and requests",
      "Drafts changes for you (shifts, hours, availability, requests) and does nothing until you tap Confirm",
      "Offers the next step, like publishing shifts she just created",
      "Talk to her hands-free on the web and in the phone app",
      "Sees only what your role allows, just like the rest of NexShift",
    ],
  },
  {
    id: "mobile",
    icon: Smartphone,
    title: "Web and phone",
    summary: "Everything on the web, and a phone app for iPhone and Android for the people on the floor.",
    points: [
      "Staff check shifts, ask for changes and set availability from their phone",
      "Managers approve requests and edit and publish the day's schedule on the go",
      "Sign in with email or Google, or with Apple on iPhone",
    ],
  },
];

/** The steps from sign-up to analytics, shown on the homepage and expanded on How it works. */
export const STEPS = [
  {
    t: "Create your organization",
    d: "Sign up, name your organization and add your first location with its address, time zone and opening hours.",
    more: [
      "Pick your type of practice and NexShift starts you with the positions it usually needs. Rename, add or delete them any time.",
      "Add more locations whenever you're ready. Each keeps its own hours and team.",
    ],
  },
  {
    t: "Invite your team",
    d: "Invite people by email as staff, managers or admins, and choose the locations they work at.",
    more: [
      "They get an email, create an account and land in the right place.",
      "Give each person their positions, so they can only be scheduled for work they're set up to do.",
      "Staff set their own availability: the hours they can work and the days they need off.",
    ],
  },
  {
    t: "Build the schedule",
    d: "Add shifts for each location as drafts. NexShift warns you about conflicts as you go.",
    more: [
      "Nobody is booked into overlapping shifts, and availability conflicts show right on the schedule.",
      "Leave shifts open and fill them later, or ask Nia to draft a week of shifts for you.",
      "Coverage gaps show the open hours nobody's working yet.",
    ],
  },
  {
    t: "Publish and run the week",
    d: "Publish, and everyone on the schedule is notified by email and push.",
    more: [
      "Staff accept their shifts, ask for time off or a different time, or swap with a coworker.",
      "Managers approve or deny from the web or their phone, and the schedule updates itself.",
    ],
  },
  {
    t: "See what's working",
    d: "Analytics show scheduled hours, coverage and requests over any period, for one location or all of yours.",
    more: [
      "Compare scheduled hours and coverage with the period before.",
      "A weekday-by-hour map shows the opening hours that keep going uncovered.",
      "See who's carrying the most hours, and how quickly requests get answered.",
      "Nia points out what stands out, and answers questions about the numbers.",
    ],
  },
];
