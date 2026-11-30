const actionButton = document.querySelector("#action");
const videoHeading = document.querySelector("#heading");
const videoPlayer = document.querySelector("#video");

const params = new URLSearchParams(window.location.search);
const role = params.get("role");
const isStreamer = role !== "viewer";

const signalingChannel = new BroadcastChannel("webrtc-signaling");

if (isStreamer) {
    actionButton.textContent = "Start stream";
    videoHeading.textContent = "Streamer stream";
} else {
    actionButton.textContent = "Join stream";
    videoHeading.textContent = "Viewer stream";
}

const peer = new RTCPeerConnection();

peer.addEventListener("icecandidate", (event) => {
    console.log("ice candidate:", event.candidate);
    if (!event.candidate) return;

    const serializedCandidate = event.candidate?.toJSON();
    console.log("serializedCandidate", serializedCandidate);
    signalingChannel.postMessage({ kind: "ice-candidate", data: serializedCandidate });
});

peer.addEventListener("connectionstatechange", () => {
    console.log("peer.connectionState", peer.connectionState);
});

async function startStream() {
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
	const { kind, data } = event.data;
	console.log(`[streamer] kind: ${kind}, data: ${JSON.stringify(data, 2)}`);

	if (kind === "sdp-offer") {
	    await peer.setRemoteDescription(data);

	    const answer = await peer.createAnswer();
	    console.log("answer sent:", answer);
	    await peer.setLocalDescription(answer);
	    signalingChannel.postMessage({ kind: "sdp-answer", data: answer });
	} else if (kind === "ice-candidate") {
	    const iceCandidate = new RTCIceCandidate(data);
	    await peer.addIceCandidate(iceCandidate);
	}
    });
}

async function joinStream() {
    peer.addEventListener("track", (event) => {
	console.log("viewer received track:", event.track.kind);
	videoPlayer.srcObject = event.streams[0];
    });

    signalingChannel.addEventListener("message", async (event) => {
	const { kind, data } = event.data;
	console.log(`[viewer] kind: ${kind}, data: ${JSON.stringify(data, 2)}, data type: ${typeof data}`);

	if (kind === "sdp-answer") {
	    await peer.setRemoteDescription(data);
	} else if (kind === "ice-candidate") {
	    const iceCandidate = new RTCIceCandidate(data);
	    await peer.addIceCandidate(iceCandidate);
	}
    });

    const offer = await peer.createOffer({
	offerToReceiveAudio: true,
	offerToReceiveVideo: true,
    });
    console.log("offer sent:", offer);
    await peer.setLocalDescription(offer);
    signalingChannel.postMessage({ kind: "sdp-offer", data: offer });
}

actionButton.addEventListener("click", async () => {
    if (isStreamer) {
	startStream();
    } else {
	joinStream();
    }
});

// async () => {
//     const stream = await navigator.mediaDevices.getDisplayMedia({
// 	video: true,
// 	audio: true,
// 	windowAudio: "window",
// 	systemAudio: "include",
//     });

//     localVideo.srcObject = stream;

//     const peerA = new RTCPeerConnection();
//     const peerB = new RTCPeerConnection();

//     peerA.onicecandidate = async (event) => {
// 	console.log("peerA's candidate:", event.candidate);

// 	try {
// 	    await peerB.addIceCandidate(event.candidate);
// 	} catch (err) {
// 	    console.error("peerB rejected candidate", err);
// 	}
//     };

//     peerB.onicecandidate = async (event) => {
// 	console.log("peerB's candidate:", event.candidate);

// 	try {
// 	    await peerA.addIceCandidate(event.candidate);
// 	} catch (err) {
// 	    console.error("peerA rejected candidate", err);
// 	}
//     };

//     peerA.onconnectionstatechange = () => {
// 	console.log("peerA's connection state:", peerA.connectionState);
//     };

//     peerB.onconnectionstatechange = () => {
// 	console.log("peerB's connection state:", peerB.connectionState);
//     };

//     peerA.oniceconnectionstatechange = () => {
// 	console.log("peerA's ICE connection state:", peerA.iceConnectionState);
//     };

//     peerB.oniceconnectionstatechange = () => {
// 	console.log("peerB's ICE connection state:", peerB.iceConnectionState);
//     };

//     peerB.ontrack = (event) => {
// 	console.log("peerB received track:", event.track.kind);
// 	remoteVideo.srcObject = event.streams[0];
//     };

//     for (const track of stream.getTracks()) {
// 	peerA.addTrack(track, stream);
//     };

//     const offer = await peerA.createOffer({
// 	offerToReceiveAudio: true,
// 	offerToReceiveVideo: true,
//     });
//     await peerA.setLocalDescription(offer);
//     await peerB.setRemoteDescription(offer);

//     const answer = await peerB.createAnswer();
//     await peerB.setLocalDescription(answer);
//     await peerA.setRemoteDescription(answer);
// };
