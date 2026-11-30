# I live here

A story of fire and dice, of loss and place. Halim Madi, 2026.

It is the story of two places, BO18 in Beirut and CounterPulse in the
Tenderloin. It was first told on stage, at the CounterPulse gala in March 2025. This is its version for the web. The page is unlisted: nothing links to
it and search engines are asked to stay away.

## How it reads

The story goes down a spiral staircase, one line per step. Each step has two
faces: English on the front, Arabic on the back. The stair turns as you
scroll, so every line comes to you twice, first in Arabic, low on the left,
then half a turn later in English, on the right. The page opens on the Arabic.

- The Arabic is Lebanese. The switch in the bottom right corner changes it to
  Fusha.
- The page starts white and goes below ground halfway down, where it turns
  black. There is a faint light at the very bottom.
- Dice tumble over the left of the page. A fire starts in the bottom right
  corner and spreads along the bottom edge. Both are white with black edges
  while the page is white, and turn black when the black page reaches them.
  Neither has a clock: they only move when the page is scrolled.
- The pictures sit behind the stair, greyed and almost gone. A footnote number
  opens its picture. A click on a picture walks the page to its line.
- One line for everything that is drawn. The dice, the flames and the frames
  of the pictures share the same thin edge (`--hair` in `style.css`), black on
  the white page and white on the black one. The page and the stair have no
  lines, only greys.
- The story asks the reader not to scroll back up, the way Orpheus was asked
  not to look back. Scroll up and the text fades. The rule is lifted once the
  bottom has been reached.

## Files

| File         | What it holds                                      |
| ------------ | -------------------------------------------------- |
| `index.html` | The page: a title and a few empty blocks           |
| `story.js`   | The text, in English, Lebanese Arabic and Fusha    |
| `stair.js`   | The staircase, the dice, the pictures and the fire |
| `style.css`  | The look                                           |
| `img/`       | The pictures, named after their footnote number    |

No build step and no library. Open `index.html` from a local server and it
runs. Add `#free` to the address to read without the rule.

## Pictures

- 1: Jean-Baptiste-Camille Corot, Orpheus Leading Eurydice from the
  Underworld, 1861. Museum of Fine Arts, Houston. Public domain, from
  Wikimedia Commons.
- 22: page 3 of the complaint in Hastings College of the Law v. City and
  County of San Francisco, N.D. Cal., case 3:20-cv-03033, filed May 4, 2020.
- 24 to 26: Borderline at CounterPulse, December 2024.
- 27, 28 and 29: photographs by Halim Madi.
- 34: drawn from San Francisco's street centerlines (DataSF). The streets the
  city files under the Tenderloin are in bold.
- The other pictures are the slides of the talk as it was given in 2025.
