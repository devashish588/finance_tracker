# Galla v4: two-colour houses and real motion

**Why:** the owner asked for a new colour combination, more realistic animation and a little scroll-driven type.

- **Colour:** every wall now has a partner, like an old painted house: a bright wall, two lime lines, a deep band. The band is also the action colour. New default: marigold and rani pink. Saved colours keep their key (`settings.wall`) and gain a band, so nothing in the data changes. `tests/wall.test.ts` checks text contrast for all twelve, and for 64 colours someone might pick, in light and dark.
- **Focal moment:** the first screen tells one month by scrolling. The same Rs 21,000 is gone by day 22 without Galla and lasts 30 days with it. The sums live in `storyAt` and are tested. Next is always on screen, so nobody has to scroll.
- **Continuity:** on Home the daily number shrinks into a header as the list comes up. The tab marker slides.
- **Physics:** fired clay does not squash, so the pot rocks on its base. Coins fall, bounce, lie flat and go. Buttons use a sampled damped spring.
- **Not done:** no animation library, no section-by-section fades. `scrolltype.co` could not be found, so the effects are our own.
- **Reduced motion:** no springs, coins or turning; the story still follows the scroll.
- **Glass (added on request):** the list on Home and every rising panel are frosted glass, 80% filled so text stays readable over any wall. Solid where the browser cannot blur, or when the phone asks for less transparency. One `Panel` in `components/ui.tsx` holds the handle, swipe down to close, and tap above to close.
