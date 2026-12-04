# Working on yDelta

Read `DESIGN.md` before any change to how something looks, reads or moves, and follow it. It follows the design language of Aave's app and sets the colours, the Inter type scale, the 4px spacing scale, corners, control sizes, the four allowed button kinds, modals, illustrations and motion. Use the tokens in `app/globals.css`; do not add raw values that are not on a scale.

Copy follows the voice in `DESIGN.md`: short, direct, plain English, no over-explaining, no em dashes.

When unsure about a design choice, ask the owner with a multiple-choice question rather than guessing.

After a change: build (`npm run build`), check desktop (1440 wide) and phone (390 wide), run the walkthroughs, and share screenshots (and a short clip for motion).

Code map:
- `app/page.tsx` the landing page; `app/app/` the test app.
- `components/` screens and parts; `components/test-kit.tsx` the Test mode modal; `components/ui.tsx` the Confirm popup; `components/action-art.tsx` the action illustrations.
- `lib/sim` the protocol simulation; `lib/tours.ts` the walkthroughs.
