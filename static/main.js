const actionButton = document.querySelector("#action");
const videoHeading = document.querySelector("#heading");
const videoPlayer = document.querySelector("#video");

const params = new URLSearchParams(window.location.search);
const role = params.get("role");
const isStreamer = role !== "viewer";

if (isStreamer) {
    actionButton.textContent = "Start stream";
    videoHeading.textContent = "Streamer stream";
} else {
    actionButton.textContent = "Join stream";
    videoHeading.textContent = "Viewer stream";
}

/**
 * @param {RTCPeerConnection} peer
 * @param {WebSocket} signalingChannel
 */
async function startStream(peer, signalingChannel) {
    const stream = await navigator.mediaDevices.getDisplayMedia({
	video: true,
	audio: true,
	windowAudio: "window",
	systemAudio: "include",
    });

    videoPlayer.srcObject = stream;

    for (const track of stream.getTracks()) {
	peer.addTrack(track, stream);
    }

    signalingChannel.addEventListener("message", async (event) => {
	const { kind, data } = JSON.parse(event.data);
	console.log(`[streamer] kind: ${kind}, data: ${JSON.stringify(data, 2)}`);

	if (kind === "sdp-offer") {
	    await peer.setRemoteDescription(data);

	    const answer = await peer.createAnswer();
	    console.log("answer sent:", answer);
	    await peer.setLocalDescription(answer);
	    const sdpAnswer = { kind: "sdp-answer", data: answer };
	    signalingChannel.send(JSON.stringify(sdpAnswer));
	} else if (kind === "ice-candidate") {
	    const iceCandidate = new RTCIceCandidate(data);
	    await peer.addIceCandidate(iceCandidate);
	}
    });
}

/**
 * @param {RTCPeerConnection} peer
 * @param {WebSocket} signalingChannel
 */
async function joinStream(peer, signalingChannel) {
    peer.addEventListener("track", (event) => {
	console.log("viewer received track:", event.track.kind);
	videoPlayer.srcObject = event.streams[0];
    });

    signalingChannel.addEventListener("message", async (event) => {
	const { kind, data } = JSON.parse(event.data);
	console.log(`[viewer] kind: ${kind}, data: ${JSON.stringify(data, 2)}, data type: ${typeof data}`);

	if (kind === "sdp-answer") {
	    await peer.setRemoteDescription(data);
	} else if (kind === "ice-candidate") {
	    const iceCandidate = new RTCIceCandidate(data);
	    await peer.addIceCandidate(iceCandidate);
	}
    });

    peer.addTransceiver("video", { direction: "recvonly" });
    peer.addTransceiver("audio", { direction: "recvonly" });
    const offer = await peer.createOffer();
    console.log("offer sent:", offer);
    await peer.setLocalDescription(offer);
    const sdpOffer = { kind: "sdp-offer", data: offer };
    signalingChannel.send(JSON.stringify(sdpOffer));
}

/**
 *
 * @param {number} timeoutMs
 * @returns {Promise<WebSocket>}
 */
function setupSignalingChannel(timeoutMs = 5000) {
    const wsUrl = new URL("/ws", window.location.href);
    wsUrl.protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const signalingChannel = new WebSocket(wsUrl);

    return new Promise((resolve, reject) => {
	if (signalingChannel.readyState === WebSocket.OPEN) {
	    return resolve(signalingChannel);
	}

	if ([WebSocket.CLOSING, WebSocket.CLOSED].includes(signalingChannel.readyState)) {
	    return reject(new Error("WebSocket is closed or closing."));
	}

	const timer = setTimeout(() => {
	    cleanup();
	    reject(new Error("Timed out waiting for WebSocket connection."));
	}, timeoutMs);

	const onOpen = () => {
	    console.log("WebSocket connected!");
	    cleanup();
	    resolve(signalingChannel)
	};

	const onError = (err) => {
	    console.error("A WebSocket error happened:", err);
	    reject(err);
	};

	const cleanup = () => {
	    clearTimeout(timer);
	    signalingChannel.removeEventListener("open", onOpen);
	    signalingChannel.removeEventListener("error", onError);
	};

	signalingChannel.addEventListener("open", onOpen);
	signalingChannel.addEventListener("error", onError);
    })
}

/**
 * @param {WebSocket} signalingChannel
 */
function setupRTCPeerConnection(signalingChannel) {
    const peer = new RTCPeerConnection();

    peer.addEventListener("icecandidate", (event) => {
	console.log("ice candidate:", event.candidate);
	if (!event.candidate) return;

	const serializedCandidate = event.candidate?.toJSON();
	console.log("serializedCandidate", serializedCandidate);
	const candidateMessage = { kind: "ice-candidate", data: serializedCandidate };
	signalingChannel.send(JSON.stringify(candidateMessage));
    });

    peer.addEventListener("connectionstatechange", () => {
	console.log("peer.connectionState", peer.connectionState);
    });

    return peer;
}

async function handleActionButtonClick() {
    const signalingChannel = await setupSignalingChannel();
    const peer = setupRTCPeerConnection(signalingChannel);

    if (isStreamer) {
	startStream(peer, signalingChannel);
    } else {
	joinStream(peer, signalingChannel);
    }
}

actionButton.addEventListener("click", handleActionButtonClick);
