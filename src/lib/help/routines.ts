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
  youtube: {
    title: "YouTube",
    purpose:
      "YouTube connects the time you plan and spend on recording and editing to what you actually publish and to your subscriber goal. Everything is entered by hand; no YouTube account connection is needed.",
    steps: [
      "Add a video with its title, optional game or series, format and stage.",
      "Use “Plan block” on a video to put a recording or editing block on your daily plan.",
      "After a session, log the actual minutes on the video or against its planned block.",
      "Move the video through idea, recording, editing and published; add the link and date when it goes live.",
      "Now and then, add a channel snapshot with subscribers and, if you like, watch hours with their window.",
    ],
    capabilities: [
      "A pipeline of videos by stage: idea, recording, editing and published.",
      "Planned time (content blocks on your plan) shown next to actual logged minutes for recording, editing or community work.",
      "Weekly counts of published videos by format, production minutes and subscriber change between snapshots.",
      "A subscriber goal with progress from your latest snapshot.",
      "Watch hours are kept per measurement window and shown as the latest figure; overlapping rolling totals are never added up.",
    ],
    tips: [
      "Weeks run Monday to Sunday in your account's timezone. A video worked on across two weeks counts its minutes in the week each entry was logged.",
      "Editing a published video's title or link doesn't count it twice; changing its published date moves it to that week.",
      "Recovery mode on the plan makes content blocks optional for the day.",
    ],
  },
} satisfies Record<string, HelpEntry>;
