# Come over: how it stands (2026-12-29)

`../index.html` is the second version. It is built from the files in `parts/`: `cd parts && python3 -I build.py ../../index.html`. What Kerim tried first is `first-version.html`.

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
- First start downloads about 42 MB.
- If two networks block each other, there is no call. Both of you read that after about 15 seconds, and then you need a new link.
- There is no button to hang up. If your friend closes the tab, reloads the page or opens another one, you read "They left." within a few seconds. If they quit the browser, it takes about 20 seconds, because nobody says goodbye and Chrome has to notice the silence. A crash, a laptop that falls asleep and internet that drops should look the same.
- Bits of the room right next to you can get through, mostly when you are close to the camera.
- The models come from addresses whose content can change: `latest` at Google, and `main` of a copy that somebody put on Hugging Face on December 16, 2026.

Online:
- GitHub Pages can serve the repository as it is. `.nojekyll` keeps it from turning the notes into web pages.
- **Straight or not at all.** Two browsers find each other through 0.peerjs.com and then send picture and sound straight to each other. In a call of 35 seconds, 15 and 20 MB went straight across, and 11 and 15 kB to 0.peerjs.com. PeerJS also brings two relay servers, but its makers [switched them off](https://github.com/orgs/peers/discussions/1172) on December 5, 2023, and their addresses are gone. `ROUTE` in `page.js` leaves them out, so that what the start page says stays true. Calls between networks that block each other would need a relay that somebody runs or pays for, and then the start page has to say so.
- **One friend per link.** Before, a second visitor with the same link saw and heard you without showing up in your room, and your friend lost your picture. The same happened when your friend reloaded the page and came in again. Now only the first visitor is answered.
- **MediaPipe stays at 0.10.35 (April 2026).** Since version 1.0.0 (July 2026) it reports to Google about once a minute: the kind of computer, the version, how many pictures it looked at and how long that took. Google leaves it to whoever runs a page to [ask visitors for consent](https://developers.google.com/edge/mediapipe/solutions/privacy) where the law wants that. 0.10.35 sent nothing in 135 seconds, and the page works just as well with it, alone and in a call.
- **Who left?** PeerJS waits until `iceConnectionState` says "failed", but in Chrome that one stays at "disconnected". Only `connectionState` says "failed", after 15 to 20 seconds, so `meet()` in `page.js` listens to that. A page that gets closed says goodbye by itself (`pagehide`).

Tests are in `tests/`. They need a Mac with Chrome, Node.js and ffmpeg, and they expect `parts/` as a folder called `new` next to them, and an `out` folder. Run them in a copy, because they write about 1.5 GB:

```sh
T=$(mktemp -d) && cp tests/* $T && cp -R parts $T/new && mkdir $T/out && cd $T
node seq.mjs '{"kase":"a","name":"va","truth":false}'   # films him
node seq.mjs '{"kase":"b","name":"vb","truth":false}'   # films her
for k in a b; do cat seq/v$k-0*.jpg > out/cam-v$k.mjpeg; ffmpeg -y -r 30 -f mjpeg -i out/cam-v$k.mjpeg -pix_fmt yuv420p -r 30 out/cam-v$k.y4m; done
P=/full/path/to/index.html node online.mjs
```

`online.mjs` (what the start page promises about a call), `leave.mjs` (what you read when your friend leaves, or when a network blocks the call), `visit.mjs` (alone), `call3.mjs` (a real call), `keys.mjs` (every key) all take the page as `P` and use these two films. `cam.mjs` makes other camera films. More tests: `load.mjs` (keeps the graphics chip busy), `score.mjs` (outline), `bits.mjs` (bits of room that stick to the person), `clock.mjs` (tracker timing), `before.mjs` (the first version with the same film).
