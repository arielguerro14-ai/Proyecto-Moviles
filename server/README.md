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

## M3 Expo test app

The root `App.tsx` launches an M3-only local test screen with family and senior
roles. It uses an in-memory request repository and scheduler, the real Expo
camera adapter, the Gemini HTTP adapter, and the mock video-call adapter. The
“Probar vencimiento de gracia” button is a test shortcut; the normal five-minute
grace timer also runs while the app is active.

Start the API with `GEMINI_API_KEY` set in the server environment, then start
Expo with `npm run start`. Set the API base URL in the M3 screen before testing
camera analysis. Use `http://10.0.2.2:3000` from the Android emulator, the
computer's LAN address from a physical phone, or `http://127.0.0.1:3000` from
an iOS simulator. The Gemini key stays on the server and must not be added to
the Expo app. The role switch simulates both M3 screens on one device; it is
not cross-device synchronization.
