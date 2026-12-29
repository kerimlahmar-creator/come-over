# Come over: how it stands (2026-12-27)

`../come-over.html` is the second version. It is built from the files in `parts/`: `cd parts && python3 build.py ../../come-over.html`. What Kerim tried first is `first-version.html`.

What Kerim said was wrong, and what changed:
- **Choppy.** The recording was the problem, not the camera: the old copy showed 20.7 new pictures a second and froze or jumped on more than half of the screen's updates. Now it is a real video, every camera picture is read directly, and nothing queues up when other programs keep the graphics chip busy. 30 a second, also next to a stand-in for a game that kept the chip about 77% busy.
- **Drifts to the side, wrong height, feet needed, furniture.** Alone, the copy stands exactly where it was filmed, so all four are right by themselves. In a call, a friend keeps a fixed step to your side, walls stop them, furniture hides them, and legs that are cut off are stretched by at most 45 cm.
- **Depth.** Distance no longer needs feet. Off by 2 to 12 cm typically, before 2 to 16.
- **Outline.** It learns the empty room first and compares every picture with it. Edge error 6.0 to 2.7 and 4.1 to 2.4 percent, flicker about half. A picture waits up to 0.12 s for the body tracker so its outline is known instead of guessed; a recording waits as long as it takes.
- **Halo idea.** Tested against a plain cut and soft light from the room. Soft light won, the halo came last every time. All three are on the H key.

Weak spots:
- Only tested with computer-made people. Never with a real person or a real camera, and calls only between two browsers on one Mac.
- Furniture in a call is an estimate from one picture of the empty room.
- A friend who stands too close to their camera has no head in your room, and their head is cut off if your screen is tilted low. The page tells you both.
- With two calls and a game on one busy Mac, calls dropped to 6 to 19 pictures a second.
- First start downloads about 44 MB.

Tests are in `tests/`. They expect `parts/` as a folder called `new` next to them, and an `out` folder. `seq.mjs` films the test people and `cam.mjs` makes camera films out of that. Then: `visit.mjs` (alone), `call3.mjs` (a real call), `keys.mjs` (every key), `load.mjs` (keeps the graphics chip busy), `score.mjs` (outline), `bits.mjs` (bits of room that stick to the person), `clock.mjs` (tracker timing), `before.mjs` (the first version with the same film).
