"use client";

import { useEffect } from "react";

type ReviewWindow = Window & { SG_FEEDBACK?: boolean; SG_FEEDBACK_API?: string };

/**
 * The reviewers' white "Kommentaar" button on the site and the admin while the site is in review (the layouts decide
 * with reviewCommentsOn). It is the same button as on the design review pages, public/design/feedback.js: say what
 * you like or what should change, point at a place on the screen, and it goes to the team's Telegram through
 * /api/design-feedback. Neutral on purpose, so it never passes for part of the design. `area` tells the message
 * which part of the site the comment came from.
 */
export function ReviewComments({ area }: { area: "site" | "admin" }) {
  useEffect(() => {
    document.body.dataset.option = area;
    const w = window as ReviewWindow;
    if (w.SG_FEEDBACK || document.querySelector("script[data-review-comments]")) return;
    w.SG_FEEDBACK_API = "/api/design-feedback";
    const script = document.createElement("script");
    script.src = "/design/feedback.js";
    script.defer = true;
    script.dataset.reviewComments = "";
    document.body.appendChild(script);
  }, [area]);
  return null;
}
