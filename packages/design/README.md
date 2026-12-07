# asklog learn presentation foundations

The approved "Timecode" palettes for light and dark, the 4 px spacing scale, radii, the type scale and the formatting every screen shares (timecodes, ranges, lengths, dates, counts, matched words). The values are the ones in [docs/design.md](../../docs/design.md); `test/contrast.test.ts` holds them to its WCAG 2.2 AA table.

The web app turns the palettes into CSS variables in its root layout, and draws its components from them (`apps/web/components/ui`).
