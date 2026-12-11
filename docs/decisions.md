# Decisions

Measured choices that differ from a literal reading of the architecture, recorded so review can check them.

## Pad orientation

`pad_icons.png` and `digits_atlas.png` are drawn upright. The decal plane uses u = +X and v = −Z. The number is composed in the architecture's lower half (cash icon to its left) and the icon in the upper half, then the whole canvas is rotated 90° clockwise. After that rotation the digits read along world +Z and their tops point toward +X, which matches the reference. The base and bracket textures are 90° symmetric and stay unrotated. Trigger brackets switch to `#3CF62B` during the green windows.

## Cylinder arc

Chef `apron` uses `args.arc: 120`. `modelBuilder` treats `arc` as a partial cylinder centred on +Z (Three.js theta 0 is +Z). Full cylinders still use `thetaStart = π` so the front sits at u = 0.5. Torus `arc` was already in degrees.

## Hidden hero spoon

The hero spoon and bowl are `visible: false` at rest (pitch −50). The builder still creates those meshes so stirring can show them. They stay out of the rest-pose bounding box, which is how the 1.78 height check passes.

## Cash launch window

Bills fly for 0.35 s and must be landed by each wave's `land` time. Launches are spread from `cashLaunch[0]` to `land − 0.35`, so the last bill lands on `land`. The JSON window end is not used as the last launch.

## Customer advance

`served` counts serves that have finished (`t ≥ s + 0.45`). During `[s + 0.1, s + 0.45]` the column eases forward. The front customer hops and shrinks over `[s, s + 0.25]` and does not also step forward. Counting a serve at `s + 0.1` and adding the ease would move the column twice.

## Menu board

`menu_board.png` is painted on the model's −X face, with u along +Z. The model already faces −X, so the group is not given the layout's extra −90° yaw. It is tilted 22° so the top leans back toward +X.

## Lighting

Lambert divides albedo by π, so the written intensities (hemi 1.15, directional 2.1) render the floor well below the §7 swatches. The runtime uses hemi 2.05 and directional 2.9, with a small snow emissive lift. A single swatch can still miss when it lands on a plank seam or a shadow; the compare report’s ΔE table is the check.
