# Come over

A friend far away walks into your room. They are their real size, they stand on your floor, and you can walk around each other. All you each need is a laptop with a camera: no app, no account, no headset.

![The same moment on two screens. On the left is his living room, on the right is her bedroom. Both people are in both rooms, side by side and at their real size.](come-over-call.jpg)

On the left is his screen, on the right is hers. The two are made by computer, and so are their rooms: this is a test call between two browsers. **Nobody has made a real call with this version yet.**

## Start a call

You both need [Chrome](https://www.google.com/chrome/) on a laptop, some space and a light on.

1. Open [the page](https://kerimlahmar-creator.github.io/come-over/), pick your height and press **Invite a friend**. Allow the camera and the microphone.
2. The page shows a link. Send it to your friend.
3. Step out of the picture until the page says "Got it. Come back in." That's how it learns what your empty room looks like. If you can't step out, press the space bar.
4. Your friend opens the link, picks their height and presses **Come in**. Then they step out for a moment too.
5. Walk around each other.

The first start takes the longest, because about 42 MB have to load. A link works once, for one friend. If one of you closes or reloads the page, the call is over and you need a new link.

**Nobody there?** Press **Try it alone**. The page films you for 12 seconds, and then you can stand next to yourself.

| Key | What it does |
|---|---|
| P | Takes a photo after 3 seconds, with both of you in it |
| H | Changes the edge around the visitor: soft light, halo or plain cut |
| F | Shows how fast everything runs |
| R | Films you again, if you're trying it alone |

## What it can't do yet

- **It hasn't met a real person.** This version was only tested with people and rooms made by computer, and only between two browsers on one Mac.
- **Some calls can't connect.** Picture and sound go straight from one browser to the other, and some networks block that, for example in schools and offices. After about 15 seconds you both read that the call can't connect. Then try another network, with a new link.
- **It needs Chrome on a computer.** Safari and Firefox lack parts that it uses. Edge should have them, but nobody has tried it, and nobody has tried a phone.
- **Furniture is a guess.** The page works out from one picture how far away your sofa is. When it's wrong, your friend stands in front of the sofa instead of behind it, or the other way around.
- **Heads can be missing.** That happens if your friend stands too close to their camera, or if your screen is tilted too low. The page then tells the one who can fix it.
- **The cut-out isn't perfect.** Small bits of your room can show right next to you.
- **A busy computer makes it choppy.** It aims for 30 pictures a second. On a Mac that ran two calls and a game at once, that fell to between 6 and 19.
- **There's no button to hang up.** To leave, close the page. Your friend then reads "They left." If your internet drops or your browser quits, that takes about 20 seconds.

## Where your picture goes

**In a call, it goes straight to your friend.** The picture, the sound and the measurements that put you in the right place go from your browser to theirs, encrypted, with no server in between. Your room is cut out before anything leaves your computer. The page records nothing, but each of you can take a photo with P, and the other one isn't told.

**If you try it alone, your picture stays on your computer.**

A few servers help. Like every website, they see your network address:

| Server | What it's for | What it gets |
|---|---|---|
| `0.peerjs.com` | Connects the two of you. It's the free server of PeerJS | The code in your link, and both network addresses. Never picture or sound |
| `stun.l.google.com` | Tells your browser its own address, so that your friend's browser can find it | Nothing else |
| `cdn.jsdelivr.net`, `storage.googleapis.com`, `huggingface.co`, `us.aws.cdn.hf.co` | Hold the parts that the page loads | Nothing else |

PeerJS used to have relay servers for networks that block the straight way. Its makers [switched them off](https://github.com/orgs/peers/discussions/1172) in December 2023, and this page doesn't use any.

## What it's made with

The page loads these when it starts. Their licenses all allow this use.

| Part | What it does | License |
|---|---|---|
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 0.10.35, by Google | Runs the body tracker | Apache 2.0 |
| [Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker), full and lite, by Google | The model that finds your body in the picture | [Apache 2.0](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf) |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1, by Microsoft | Runs the depth model | MIT |
| [Depth Anything V2](https://github.com/DepthAnything/Depth-Anything-V2), small, for indoors, in [this copy](https://huggingface.co/Rishabh12j/depth-anything-v2-metric-indoor-small-ONNX) | The model that guesses how far away your furniture is | Apache 2.0 |
| [PeerJS](https://github.com/peers/peerjs) 1.5.4 | Connects the two browsers | MIT |

The people in the pictures are from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT). So are the ones in [the clip](come-over-clip.mp4), which still shows the first version.

**AI:** Claude Code wrote the code, the tests and this file.

## Work on it

`index.html` is one file, built from the parts in `come-over-next/parts`. Change those, then build it again:

```sh
cd come-over-next/parts && python3 -I build.py ../../index.html
```

It also works if you open `index.html` from your own disk. Then it shows a code instead of a link, and your friend opens their copy and presses **I have a code**.

[The notes](come-over-next/NOTES.md) say what was measured, what is weak and how to run the tests.

## License

[MIT](LICENSE)
