# Endpoint science facts

These are authored background facts, not measurements or claims about what appeared in a run. `public/investigation-journal.js` stores the sentences locally; the presenter does not request these sources.

### `reveal`

The pale band of the Milky Way is the glow of stars seen together as we look along our galaxy’s disk.

[NASA, Galaxies — Our Milky Way](https://science.nasa.gov/universe/galaxies/) — The band marks the stellar disk seen edge-on.

### `future-sky`

Five of the Big Dipper’s seven stars travel together around the Milky Way, but the star at the tip of the handle is not one of them.

[AMNH Hayden Planetarium, The Big Dipper Through Time — transcript](https://www.amnh.org/research/hayden-planetarium/blog/skylight-the-big-dipper-through-time/) — The visualization distinguishes the five co-moving stars from the tip and outer bowl star.

### `mars-transfer`

About every 26 months, Earth and Mars reach positions that let a spacecraft make the trip using less fuel.

[NASA, Mars Mission Timeline — Launch](https://science.nasa.gov/planetary-science/programs/mars-exploration/mission-timeline/) — The energy-efficient Earth–Mars geometry recurs about every 26 months; that interval is not flight time.

### `sunrise-year`

In Los Angeles, the year’s earliest sunrise comes before the June solstice, not on the longest day itself.

[US Naval Observatory, Sunrise and Sunset Times Near the Solstices](https://aa.usno.navy.mil/faq/rs_solstices) — The middle northern latitude result applies to Los Angeles; clock time of sunrise is distinct from its measured bearing.

### `star_cluster`

The Hyades has two tails made of stars: one stretches ahead of the cluster and the other trails behind.

[ESA/Gaia, Evolution of Hyades star cluster](https://www.esa.int/ESA_Multimedia/Videos/2021/03/Evolution_of_Hyades_star_cluster_from_-_650_million_years_ago_until_now) — Gaia identifies leading and trailing stellar tails; this is not a claim that the demo resolves them.

### `gravitational_lensing`

When a massive galaxy lines up between us and a more distant galaxy, the distant galaxy’s light can appear as an Einstein ring.

[NASA Hubble, Gravitational Lenses — Einstein Rings](https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubbles-gravitational-lenses/) — A foreground lens aligned with the observer and background source can produce a ring. The M 31 comparison is illustrative, not a sighting.

## Focused verification (December 2, 2026)

| Command | Result | Evidence |
| --- | --- | --- |
| `node.exe --test test/investigation-journal.test.mjs` | 8 passed, 0 failed or skipped | Journal unit tests: all six outcome formats plus report projection and tool filtering |
| `node.exe scripts/check-client-handoffs.mjs journal` | 8 passed, 0 errors | `evaluations/investigation-journal/journal.json` |
| `node.exe scripts/check-client-handoffs.mjs journal-reduced` | 8 passed, 0 errors | `evaluations/investigation-journal/journal-reduced.json` |

The Edge fixture (`scripts/fixtures/client-handoffs.js`) exercises six completions, a failed run and a late cancelled response per motion preference. It checks one labeled sentence of the expected topic in the existing conclusion after Technical steps, retained caveats and manual disclosure state, a progressive prefix or immediate reduced-motion text, and both comparison views plus explicit Finish for lensing. The new assertion failed on Reveal before implementation. These are browser fixtures, not live model or Stellarium observations.
