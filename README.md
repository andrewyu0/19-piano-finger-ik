# Piano finger IK

[Open the live lab](https://andrewyu.co/19-piano-finger-ik/) · [Read the solver](kinematics.js)

Drag the orange target along the white key. **Step** advances one iteration. **Solve IK** repeats the same calculation until the finger reaches the target or the closest point it can reach. The purple dot is the fingertip. The dashed line shows the remaining error.

- Start at 58 mm. Watch how the three joints share the motion.
- Drag to 100 mm and solve again. The target stays put and the remaining gap is visible.
- Move any joint slider to explore forward kinematics. This stops the solver, keeps the target and resets the iteration count. **Reset** restores the whole experiment.
- You can also tap the ruler. With the target focused, arrow keys move 0.1 mm, Shift + arrow moves 1 mm, Page Up and Page Down move 10 mm, and Home and End jump to the endpoints.

## Run and test

The site uses HTML, CSS, SVG and native JavaScript modules. It needs no build, install, API key or external runtime service. From the repository root, serve the files over HTTP so the browser can load the modules.

```sh
python3 -m http.server 8791 --bind 127.0.0.1
```

Open [localhost](http://127.0.0.1:8791/). Run the deterministic tests in a second terminal with Node.js 18 or newer.

```sh
node --test
```

For an optional end-to-end check, use Node.js 22 or newer, Chrome and Playwright. The first command installs the browser driver locally for this check only.

```sh
npm install --no-save --package-lock=false playwright@1.62.1
node checks/browser.cjs
node checks/browser.cjs https://andrewyu.co/19-piano-finger-ik/
```

## How the finger moves

The base sits at (0, 44) mm. The key surface runs from (0, 0) to (100, 0) mm. Positive x points right and positive y points up. Each hinge rotates clockwise relative to the preceding segment, starting from horizontal.

| Joint | Link to next point | Allowed rotation |
| --- | ---: | ---: |
| Metacarpophalangeal (MCP), knuckle | 45 mm | −20° to 45° |
| Proximal interphalangeal (PIP), middle | 28 mm | 0° to 105° |
| Distal interphalangeal (DIP), outer | 20 mm | 0° to 75° |

**Forward kinematics** accumulates the joint angles. For each link of length `L` and cumulative heading `θ`, the next point is the previous point plus `(L cos θ, −L sin θ)`. The drawing and the readouts use the same four points. Editing the DIP angle leaves both earlier links fixed.

**Inverse kinematics** uses damped least squares. For each joint, the corresponding column of the Jacobian `J` is `(tip.y − joint.y, joint.x − tip.x)`. It describes how the tip moves for a small clockwise rotation in radians. For a desired displacement `e`, the update is

```text
Δq = Jᵀ (J Jᵀ + λ² I)⁻¹ e          λ = 1.5
```

Each step tries 65% of the update, scaled down if necessary to keep the largest proposed change within 7°. It clips angles to their limits and halves the step if progress is insufficient. If eight trials fail or the solve reaches 48 iterations, it uses the separately verified pose described below. This fallback can move farther than 7° in one step. The starting pose can affect which valid solution the solver finds.

### How reachability is checked

A straight finger spans 93 mm. The farthest reachable point on the key is at `sqrt(93² − 44²) ≈ 81.9329` mm. The lab checks joint limits as well as distance.

1. For a point within that radius, set PIP and DIP to a common fraction of their respective upper limits. Increasing the fraction from zero to one shortens the base-to-tip radius monotonically. Each pairwise angle between links increases from zero to at most 180°, so each cosine term in the squared radius decreases.
2. Bisect that fraction 48 times to match the desired radius. Rotate the MCP to align the tip with the target. Check the bounded pose by forward kinematics. This supplies a valid fallback even if the local solver stalls at a straight pose.
3. Beyond the radius, the closest possible tip lies on the ray from the base to the target. The straight pose along that ray is within the limits. The solver aims for this point and finishes fully extended. The displayed error always uses the **original** target.

**Reachable** describes whether a legal pose exists. **Solved** means the current tip is within 0.05 mm of a reachable target. **At limit** means the finger reached the nearest point to an unreachable target. All computations retain full precision before display rounding.

## Evidence

[Eight numerical tests](tests/kinematics.test.js) cover known poses, single-joint movement, length invariance across 3,584 poses, joint bounds, deterministic iteration, singular starts, the exact reach boundary and invalid inputs. The target sweep checks all 1,001 selectable positions at 0.1 mm spacing.

The [browser check](checks/browser.cjs) drives the visible controls in Chrome. These are the displayed results from the same sequence on a local server.

| Action | Target x | Iterations | Error | Result |
| --- | ---: | ---: | ---: | --- |
| Reset | 58 mm | 0 | 29.28 mm | Reachable |
| Step once | 58 mm | 1 | 20.94 mm | Reachable |
| Finish solving | 58 mm | 7 | 0.05 mm | Solved |
| Drag to the far end and solve | 100 mm | 12 | 16.25 mm | Unreachable, at limit |
| Drag back and solve | 40 mm | 15 | 0.04 mm | Solved |
| Move DIP to 0° | 40 mm | 0 | 17.39 mm | Reachable |

The check also exercises pause, keyboard input, reset, diagram expansion, model notes and a touch drag and solve at a 390 px viewport width. [app.js](app.js) handles interaction and [scene.js](scene.js) draws the diagram.

## Scope and limitations

This Yamaha-inspired key and finger use synthetic dimensions and illustrative joint limits. The model treats a finger as three rigid links in one plane and the key as a fixed line. The skin is a drawing. The lab ignores collisions, tendon coupling, contact forces, key travel, time dynamics and out-of-plane motion. Poses can cross the key. Reachability refers only to the fingertip position under the stated joint limits. The lab collects no personal data and has no physical robot or hardware interface.
