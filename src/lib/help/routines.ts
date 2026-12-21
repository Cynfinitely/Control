import type { HelpEntry } from "./types";

/** Habits and YouTube production guides. */
export const routinesHelp = {
  habits: {
    title: "Habits",
    purpose:
      "Habits tracks simple daily yes / no habits. Every day is either yes, no or not logged, and the weekly counts show all three, so a forgotten day never quietly counts as a no or a yes.",
    steps: [
      "Add a habit, or tick a few of the optional examples and add them.",
      "Answer each habit once a day with Yes or No, here or on Today. Clear removes an answer.",
      "Pick an earlier day in the week grid to correct a past answer.",
      "Archive a habit you no longer track; its history is kept and it can be restored.",
    ],
    capabilities: [
      "Custom habits with your own order (move up and down), renaming and archiving.",
      "Explicit Yes, No and Clear per local date, including corrections on past dates.",
      "Module-backed habits: Exercised (from your logged workouts) and Prayed on time (from your prayer log) fill in automatically, so you never enter them twice.",
      "Weekly counts per habit such as 4 yes, 1 no, 2 unlogged, plus the share of days that have an answer.",
      "Weeks run Monday to Sunday in your account's timezone.",
    ],
    tips: [
      "Nothing is guessed from your food log: fruit or plain yoghurt never count against No added sugar.",
      "Answers are private to your account.",
      "A rest day without a workout shows as not logged, not as a no.",
    ],
  },
} satisfies Record<string, HelpEntry>;
