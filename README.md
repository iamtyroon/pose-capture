# Pose Capture

A browser-only hands-free reference capture tool. Choose front/rear camera, follow spoken pose instructions, match the on-screen pose outline, capture stills and continuous video, and download a ZIP. Hosted with GitHub Pages.

## What it does

- **Spoken guide**: each pose is read out, with countdown beeps and a shutter sound. If the phone has no working text-to-speech voice, the page says so, shows how to fix it and falls back to beeps.
- **Pose outline**: a target outline for each shot (front, profile, three-quarter, back, full body, hands) is drawn over the camera view, with your live skeleton on top (green when it matches, amber when not).
- **Corrections**: the app checks framing, distance, body turn, head tilt, shoulders, arm position and stillness, and tells you what to fix ("Turn a little more to your right", "Step back so your feet are in the frame"). With *Wait for the right pose* on, it holds each photo up to 12 seconds until the pose matches, then takes it anyway.
- The ZIP's `capture-manifest.json` records whether each photo matched its target pose.

## Privacy

No photos or video leave the device. The pose guide runs MediaPipe Pose Landmarker in the browser; only the runtime (jsDelivr) and the ~6 MB model (Google storage) are downloaded once. Turn *Pose outline and corrections* off to skip that download.

## Notes

- Native camera quality is limited by the modes the browser exposes.
- Voice on Android uses the phone's text-to-speech engine. If you hear nothing, set **Settings → Text-to-speech → Preferred engine** to **Speech Services by Google** and download the English voice.

## Files

- `index.html`, `styles.css`: page and layout
- `app.js`: camera, recording, session flow, export
- `shots.js`: the shot list and each shot's target pose
- `pose.js`: pose tracking, outline drawing and pose checks
- `voice.js`: speech with voice detection and beep fallback
- `zip.js`: ZIP writer
