# Camera analysis API

Run the API with `npm run server` after setting `GEMINI_API_KEY` in the server
process environment. The `POST /api/ai/camera-check` endpoint accepts two
base64 JPEG, PNG, or WebP data URLs, a `frameDiffPercent` from 0 to 100, and a
`riskLevel` of `bajo`, `medio`, or `alto`. Each image is limited to 4 MiB and
the request body to 12 MiB. The Gemini key is only read on the server.

The mobile app must set the camera adapter endpoint to the deployed API URL.
For LiveKit, provide `WebRtcVideoCallAdapter` with a credentials provider that
obtains short-lived participant tokens from a trusted backend; never embed a
LiveKit API secret in the app. The adapter registers the LiveKit WebRTC globals
before connecting. Native iOS/Android builds still need the installation steps
and Expo config plugin required by `@livekit/react-native`.

`AutoCheckTimerAdapter.initialize()` requests notification permission and must
be called during app setup. Background notifications can resume the in-memory
timer callback when the app is foregrounded or the notification is opened;
the use-case state itself is not persisted across a force-stop or process
termination.
