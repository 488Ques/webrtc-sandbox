## Context for a new session

Read AGENTS.md first (mentor mode).

### Done
- WebRTC screen sharing on the LAN with a Go WebSocket relay (commit e4effb5).
- I know JWTs and the LiveKit TypeScript API (I've built a LiveKit agent).
  New to me: self-hosting LiveKit, minting tokens in Go, the browser side.

### Current experiment: LiveKit screen sharing on the LAN
- Step 1, DONE: `livekit-server --dev --bind 0.0.0.0` with key devkey and
  secret `secret`. Ports: 7880 TCP (signaling), 7881 TCP, 7882 UDP (media).
  `lk room list` works.
- Step 2, NEXT: frontend.
  - Load livekit-client as an ES module (no bundler).
  - Make tokens by hand with `lk token create --join --room test --identity <id>`;
    the viewer token adds `--grant '{"canPublish":false}'`.
  - Build the LiveKit URL from the page's hostname with port 7880.
  - Streamer: `room.connect`, then `localParticipant.setScreenShareEnabled(true)`.
  - Viewer: on `RoomEvent.TrackSubscribed`, call `track.attach(video)`;
    on `TrackUnsubscribed`, call `detach`.
  - Acceptance:
    1. The viewer on another machine sees the stream.
    2. Two viewer tabs work at once.
    3. "Stop sharing" clears the viewer's video.
    4. Reloading the viewer reconnects.
- Step 3: Go `GET /token` endpoint using github.com/livekit/protocol/auth.
  Secrets come from env vars. Identities must be unique. Viewers get
  canPublish false.

### Reference
- Client SDK typedocs: https://docs.livekit.io/reference/client-sdk-js/
- Connecting: https://docs.livekit.io/home/client/connect/
- Screen share: https://docs.livekit.io/home/client/tracks/screenshare/
- Token endpoint: https://docs.livekit.io/frontends/build/authentication/endpoint/
- Go auth package: https://pkg.go.dev/github.com/livekit/protocol/auth

### Afterwards
Build the actual watch-party platform on LiveKit.
