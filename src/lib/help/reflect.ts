import type { HelpEntry } from "./types";

export const reflectHelp = {
  review: {
    title: "Weekly review",
    purpose:
      "The weekly review is a short guided routine for closing one week and preparing the next. It walks you through the modules you use, shows the relevant numbers, and lets you tick each step off.",
    steps: [
      "Open the review once a week. Home reminds you when it is still open.",
      "Go through the steps in order. Each one shows live data and links to the page where you can act.",
      "Tick a step when you are done with it.",
      'Write anything worth remembering under "Notes".',
      'Select "Complete review" to close the week.',
    ],
    capabilities: [
      "Up to six steps: clear todos and backlog, check weekly goals, spiritual catch-up, review spending, relationships, and plan the week ahead.",
      "Summary cards at the top that jump to the matching step.",
      "The todos step can move all unfinished todos from earlier days to the backlog in one action.",
      "The goals step lists this week's goals, and you can update them without leaving the page.",
      "The relationships step lists people you have not contacted within the interval you set for them.",
      "A progress bar and step count for the current week.",
      "Free-text notes saved with the week.",
      "Complete the review, or reopen it if you want to change something.",
      "A week in numbers: strength sessions, walking minutes, habit coverage, production time, releases, subscriber change, and the average of each day's last weigh-in for this week and the previous seven days, with how many days were measured.",
      "An optional private reflection on worship, service, work improvement and family time, plus one adjustment to carry into next week. Next week's review shows it at the top.",
      "An optional Sunday reminder at a time you choose, linking to the review and skipped when the week is already complete.",
    ],
    tips: [
      "Steps and cards that belong to a module you have switched off are left out, so the review only covers what you actually use.",
      "The review always covers the current week, Monday to Sunday, in your account's timezone. Days without a measurement stay blank instead of counting as zero.",
      "You can complete the review without ticking every step.",
    ],
    related: [{ label: "Settings", href: "/dashboard/settings" }],
  },

  reports: {
    title: "Reports",
    purpose:
      "Reports shows how each module you use is trending over any date range, compared with the period just before. It scores your consistency, points out wins and things that need attention, and charts the numbers. It is read-only.",
    steps: [
      "Open the range menu to pick a preset (today, this week, last month, last 90 days…) or choose a custom range on the calendar.",
      "Step to the previous or next period with the arrows, or the ← and → keys.",
      "Read the overview: your overall score, highlights and what needs attention.",
      "Scroll through each module, or jump to one from the chips under the overview.",
      "Select a figure or insight to open the page it comes from.",
    ],
    capabilities: [
      "Any range: days, weeks, months, quarters, years, rolling 7/30/90 days or a custom range of up to a year.",
      "Every figure is compared with the previous equal period. A period still in progress is compared with the same number of days of the one before.",
      "A 0–100 consistency score per module, with one line explaining how it is calculated, and an overall score.",
      "Charts per module with the previous period for comparison. Each chart can be shown as a table.",
      "Plain-language insights: big changes, streaks, gaps, targets hit or missed and weekday patterns.",
      "An activity heatmap for ranges of two weeks or more.",
      "Covers todos, plan, work, goals, food, fitness, migraine, religious, budget, career, networking, journal, weekly review and principles.",
      "Export PDF prints the report or saves it as a PDF.",
    ],
    tips: [
      "A module only appears when it is switched on. Modules with nothing logged in the range are listed at the bottom.",
      "Ranges are part of the address, so you can bookmark or share a report view.",
    ],
    related: [{ label: "Settings", href: "/dashboard/settings" }],
  },
} satisfies Record<string, HelpEntry>;
