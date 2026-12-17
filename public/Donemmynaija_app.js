/**
 * Donemmynaija Real-Time Communication App - Frontend Client
 * Developed by Donemmynaija software development / Emmanuel Kolawole Adeyemi
 */

const Donemmynaija_socket = io();
let Donemmynaija_currentUser = null;
let Donemmynaija_activeRoom = "main-room";
let Donemmynaija_localStream = null;
let Donemmynaija_peers = {};
let Donemmynaija_isDrawing = false;
let Donemmynaija_lastPoint = null;
let Donemmynaija_isSharingScreen = false;

const Donemmynaija_rtcConfig = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

document.getElementById("Donemmynaija_year").textContent = new Date().getFullYear();

const Donemmynaija_canvas = document.getElementById("Donemmynaija_whiteboard");
const Donemmynaija_ctx = Donemmynaija_canvas.getContext("2d");

/**
 * Donemmynaija_setAuthTab
 * Switches between the Register and Sign In forms.
 */
function Donemmynaija_setAuthTab(Donemmynaija_mode) {
  const Donemmynaija_regForm = document.getElementById("Donemmynaija_register_form");
  const Donemmynaija_loginForm = document.getElementById("Donemmynaija_login_form");
  const Donemmynaija_tabReg = document.getElementById("Donemmynaija_tab_register");
  const Donemmynaija_tabLogin = document.getElementById("Donemmynaija_tab_login");

  if (Donemmynaija_mode === "register") {
    Donemmynaija_regForm.classList.remove("Donemmynaija_hidden");
    Donemmynaija_loginForm.classList.add("Donemmynaija_hidden");
    Donemmynaija_tabReg.classList.add("Donemmynaija_tab_active");
    Donemmynaija_tabLogin.classList.remove("Donemmynaija_tab_active");
  } else {
    Donemmynaija_loginForm.classList.remove("Donemmynaija_hidden");
    Donemmynaija_regForm.classList.add("Donemmynaija_hidden");
    Donemmynaija_tabLogin.classList.add("Donemmynaija_tab_active");
    Donemmynaija_tabReg.classList.remove("Donemmynaija_tab_active");
  }
  document.getElementById("Donemmynaija_auth_message").textContent = "";
}

/**
 * Donemmynaija_enterWorkspace
 * Activates the collaboration workspace for the authenticated user.
 */
function Donemmynaija_enterWorkspace(Donemmynaija_payload) {
  Donemmynaija_currentUser = Donemmynaija_payload.Donemmynaija_user;
  localStorage.setItem("Donemmynaija_rt_session", JSON.stringify(Donemmynaija_payload));

  document.getElementById("Donemmynaija_auth_section").classList.add("Donemmynaija_hidden");
  document.getElementById("Donemmynaija_workspace").classList.remove("Donemmynaija_hidden");
  document.getElementById("Donemmynaija_logout_btn").classList.remove("Donemmynaija_hidden");
  document.getElementById("Donemmynaija_user_badge").textContent = Donemmynaija_currentUser.Donemmynaija_display_name;
}

/**
 * Donemmynaija_logout
 * Signs out the user and clears local session storage.
 */
function Donemmynaija_logout() {
  localStorage.removeItem("Donemmynaija_rt_session");
  window.location.reload();
}

/**
 * Donemmynaija_joinRoom
 * Acquires camera/mic media, loads encrypted room history, and joins Socket.io room.
 */
async function Donemmynaija_joinRoom() {
  Donemmynaija_activeRoom = document.getElementById("Donemmynaija_room_input").value.trim() || "main-room";

  try {
    Donemmynaija_localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    document.getElementById("Donemmynaija_local_video").srcObject = Donemmynaija_localStream;
    document.getElementById("Donemmynaija_toggle_cam_btn").disabled = false;
    document.getElementById("Donemmynaija_toggle_mic_btn").disabled = false;
    document.getElementById("Donemmynaija_share_screen_btn").disabled = false;
  } catch (Donemmynaija_err) {
    console.warn("Camera/Mic not available; continuing in chat/whiteboard mode.", Donemmynaija_err);
  }

  await Donemmynaija_loadRoomHistory(Donemmynaija_activeRoom);

  Donemmynaija_socket.emit("Donemmynaija_join_room", {
    Donemmynaija_room: Donemmynaija_activeRoom,
    Donemmynaija_displayName: Donemmynaija_currentUser.Donemmynaija_display_name
  });

  document.getElementById("Donemmynaija_join_btn").disabled = true;
}

/**
 * Donemmynaija_createPeerConnection
 * Creates a WebRTC RTCPeerConnection for a remote peer and attaches local tracks.
 */
function Donemmynaija_createPeerConnection(Donemmynaija_peerId, Donemmynaija_displayName) {
  const Donemmynaija_pc = new RTCPeerConnection(Donemmynaija_rtcConfig);
  Donemmynaija_peers[Donemmynaija_peerId] = Donemmynaija_pc;

  if (Donemmynaija_localStream) {
    Donemmynaija_localStream.getTracks().forEach((Donemmynaija_track) => {
      Donemmynaija_pc.addTrack(Donemmynaija_track, Donemmynaija_localStream);
    });
  }

  Donemmynaija_pc.onicecandidate = (Donemmynaija_event) => {
    if (Donemmynaija_event.candidate) {
      Donemmynaija_socket.emit("Donemmynaija_signal", {
        Donemmynaija_to: Donemmynaija_peerId,
        Donemmynaija_signalData: { candidate: Donemmynaija_event.candidate }
      });
    }
  };

  Donemmynaija_pc.ontrack = (Donemmynaija_event) => {
    Donemmynaija_addRemoteVideo(Donemmynaija_peerId, Donemmynaija_displayName, Donemmynaija_event.streams[0]);
  };

  return Donemmynaija_pc;
}

/**
 * Donemmynaija_addRemoteVideo
 * Renders or updates a video tile for a connected remote peer.
 */
function Donemmynaija_addRemoteVideo(Donemmynaija_peerId, Donemmynaija_displayName, Donemmynaija_stream) {
  let Donemmynaija_tile = document.getElementById(`Donemmynaija_tile_${Donemmynaija_peerId}`);
  if (!Donemmynaija_tile) {
    Donemmynaija_tile = document.createElement("div");
    Donemmynaija_tile.id = `Donemmynaija_tile_${Donemmynaija_peerId}`;
    Donemmynaija_tile.className = "Donemmynaija_video_tile";
    Donemmynaija_tile.innerHTML = `<video autoplay playsinline></video><span class="Donemmynaija_video_label">${Donemmynaija_displayName}</span>`;
    document.getElementById("Donemmynaija_video_grid").appendChild(Donemmynaija_tile);
  }
  Donemmynaija_tile.querySelector("video").srcObject = Donemmynaija_stream;
}

/**
 * Donemmynaija_toggleScreenShare
 * Switches the outgoing video track between the webcam and screen capture.
 */
async function Donemmynaija_toggleScreenShare() {
  if (!Donemmynaija_localStream) return;

  if (!Donemmynaija_isSharingScreen) {
    const Donemmynaija_screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const Donemmynaija_screenTrack = Donemmynaija_screenStream.getVideoTracks()[0];

    Object.values(Donemmynaija_peers).forEach((Donemmynaija_pc) => {
      const Donemmynaija_sender = Donemmynaija_pc.getSenders().find((s) => s.track && s.track.kind === "video");
      if (Donemmynaija_sender) Donemmynaija_sender.replaceTrack(Donemmynaija_screenTrack);
    });

    document.getElementById("Donemmynaija_local_video").srcObject = Donemmynaija_screenStream;
    Donemmynaija_isSharingScreen = true;
    document.getElementById("Donemmynaija_share_screen_btn").textContent = "Stop Sharing";

    Donemmynaija_screenTrack.onended = () => Donemmynaija_stopScreenShare();
  } else {
    Donemmynaija_stopScreenShare();
  }
}

/**
 * Donemmynaija_stopScreenShare
 * Restores the user's webcam track to all active WebRTC peer connections.
 */
function Donemmynaija_stopScreenShare() {
  const Donemmynaija_camTrack = Donemmynaija_localStream.getVideoTracks()[0];
  Object.values(Donemmynaija_peers).forEach((Donemmynaija_pc) => {
    const Donemmynaija_sender = Donemmynaija_pc.getSenders().find((s) => s.track && s.track.kind === "video");
    if (Donemmynaija_sender) Donemmynaija_sender.replaceTrack(Donemmynaija_camTrack);
  });
  document.getElementById("Donemmynaija_local_video").srcObject = Donemmynaija_localStream;
  Donemmynaija_isSharingScreen = false;
  document.getElementById("Donemmynaija_share_screen_btn").textContent = "Share Screen";
}

/**
 * Donemmynaija_loadRoomHistory
 * Fetches decrypted chat messages and shared files for the room from the server.
 */
async function Donemmynaija_loadRoomHistory(Donemmynaija_room) {
  const Donemmynaija_res = await fetch(`/api/rooms/${encodeURIComponent(Donemmynaija_room)}/history`);
  const Donemmynaija_data = await Donemmynaija_res.json();

  document.getElementById("Donemmynaija_chat_box").innerHTML = "";
  Donemmynaija_data.Donemmynaija_messages.forEach(Donemmynaija_renderChatMessage);

  document.getElementById("Donemmynaija_files_list").innerHTML = "";
  Donemmynaija_data.Donemmynaija_files.forEach(Donemmynaija_renderFileItem);
}

/**
 * Donemmynaija_renderChatMessage
 * Appends a single chat message element to the chat box.
 */
function Donemmynaija_renderChatMessage(Donemmynaija_msg) {
  const Donemmynaija_box = document.getElementById("Donemmynaija_chat_box");
  const Donemmynaija_el = document.createElement("div");
  Donemmynaija_el.className = "Donemmynaija_chat_item";
  const Donemmynaija_strong = document.createElement("strong");
  Donemmynaija_strong.textContent = `${Donemmynaija_msg.Donemmynaija_sender}: `;
  Donemmynaija_el.appendChild(Donemmynaija_strong);
  Donemmynaija_el.appendChild(document.createTextNode(Donemmynaija_msg.Donemmynaija_text));
  Donemmynaija_box.appendChild(Donemmynaija_el);
  Donemmynaija_box.scrollTop = Donemmynaija_box.scrollHeight;
}

/**
 * Donemmynaija_renderFileItem
 * Adds a shared file record with a decrypt-and-download button.
 */
function Donemmynaija_renderFileItem(Donemmynaija_file) {
  const Donemmynaija_list = document.getElementById("Donemmynaija_files_list");
  const Donemmynaija_row = document.createElement("div");
  Donemmynaija_row.className = "Donemmynaija_file_item";
  Donemmynaija_row.innerHTML = `
    <span><strong>${Donemmynaija_file.Donemmynaija_filename}</strong> (${Donemmynaija_file.Donemmynaija_sender})</span>
    <button class="Donemmynaija_btn Donemmynaija_btn_outline" onclick="Donemmynaija_downloadFile(${Donemmynaija_file.Donemmynaija_id})">Download</button>
  `;
  Donemmynaija_list.prepend(Donemmynaija_row);
}

/**
 * Donemmynaija_downloadFile
 * Requests a decrypted file from the server and triggers a browser download.
 */
async function Donemmynaija_downloadFile(Donemmynaija_fileId) {
  const Donemmynaija_res = await fetch(`/api/files/${Donemmynaija_fileId}`);
  const Donemmynaija_data = await Donemmynaija_res.json();
  const Donemmynaija_link = document.createElement("a");
  Donemmynaija_link.href = Donemmynaija_data.Donemmynaija_dataUrl;
  Donemmynaija_link.download = Donemmynaija_data.Donemmynaija_filename;
  Donemmynaija_link.click();
}

/**
 * Donemmynaija_drawLine
 * Draws a line segment onto the shared HTML5 canvas whiteboard.
 */
function Donemmynaija_drawLine(Donemmynaija_x0, Donemmynaija_y0, Donemmynaija_x1, Donemmynaija_y1, Donemmynaija_color, Donemmynaija_size) {
  Donemmynaija_ctx.beginPath();
  Donemmynaija_ctx.moveTo(Donemmynaija_x0, Donemmynaija_y0);
  Donemmynaija_ctx.lineTo(Donemmynaija_x1, Donemmynaija_y1);
  Donemmynaija_ctx.strokeStyle = Donemmynaija_color;
  Donemmynaija_ctx.lineWidth = Donemmynaija_size;
  Donemmynaija_ctx.lineCap = "round";
  Donemmynaija_ctx.stroke();
}

/**
 * Donemmynaija_getCanvasPoint
 * Converts mouse coordinates into scaled canvas coordinates.
 */
function Donemmynaija_getCanvasPoint(Donemmynaija_event) {
  const Donemmynaija_rect = Donemmynaija_canvas.getBoundingClientRect();
  return {
    x: ((Donemmynaija_event.clientX - Donemmynaija_rect.left) / Donemmynaija_rect.width) * Donemmynaija_canvas.width,
    y: ((Donemmynaija_event.clientY - Donemmynaija_rect.top) / Donemmynaija_rect.height) * Donemmynaija_canvas.height
  };
}

// Socket.io Event Handlers
Donemmynaija_socket.on("Donemmynaija_existing_peers", async (Donemmynaija_peersList) => {
  for (const Donemmynaija_peer of Donemmynaija_peersList) {
    const Donemmynaija_pc = Donemmynaija_createPeerConnection(Donemmynaija_peer.Donemmynaija_socketId, Donemmynaija_peer.Donemmynaija_displayName);
    const Donemmynaija_offer = await Donemmynaija_pc.createOffer();
    await Donemmynaija_pc.setLocalDescription(Donemmynaija_offer);
    Donemmynaija_socket.emit("Donemmynaija_signal", {
      Donemmynaija_to: Donemmynaija_peer.Donemmynaija_socketId,
      Donemmynaija_signalData: { sdp: Donemmynaija_pc.localDescription }
    });
  }
});

Donemmynaija_socket.on("Donemmynaija_signal", async ({ Donemmynaija_from, Donemmynaija_displayName, Donemmynaija_signalData }) => {
  let Donemmynaija_pc = Donemmynaija_peers[Donemmynaija_from];
  if (!Donemmynaija_pc) {
    Donemmynaija_pc = Donemmynaija_createPeerConnection(Donemmynaija_from, Donemmynaija_displayName);
  }

  if (Donemmynaija_signalData.sdp) {
    await Donemmynaija_pc.setRemoteDescription(new RTCSessionDescription(Donemmynaija_signalData.sdp));
    if (Donemmynaija_signalData.sdp.type === "offer") {
      const Donemmynaija_answer = await Donemmynaija_pc.createAnswer();
      await Donemmynaija_pc.setLocalDescription(Donemmynaija_answer);
      Donemmynaija_socket.emit("Donemmynaija_signal", {
        Donemmynaija_to: Donemmynaija_from,
        Donemmynaija_signalData: { sdp: Donemmynaija_pc.localDescription }
      });
    }
  } else if (Donemmynaija_signalData.candidate) {
    await Donemmynaija_pc.addIceCandidate(new RTCIceCandidate(Donemmynaija_signalData.candidate));
  }
});

Donemmynaija_socket.on("Donemmynaija_peer_left", ({ Donemmynaija_socketId }) => {
  if (Donemmynaija_peers[Donemmynaija_socketId]) {
    Donemmynaija_peers[Donemmynaija_socketId].close();
    delete Donemmynaija_peers[Donemmynaija_socketId];
  }
  const Donemmynaija_tile = document.getElementById(`Donemmynaija_tile_${Donemmynaija_socketId}`);
  if (Donemmynaija_tile) Donemmynaija_tile.remove();
});

Donemmynaija_socket.on("Donemmynaija_chat_message", Donemmynaija_renderChatMessage);
Donemmynaija_socket.on("Donemmynaija_file_shared", Donemmynaija_renderFileItem);
Donemmynaija_socket.on("Donemmynaija_draw", (Donemmynaija_p) => {
  Donemmynaija_drawLine(Donemmynaija_p.x0, Donemmynaija_p.y0, Donemmynaija_p.x1, Donemmynaija_p.y1, Donemmynaija_p.color, Donemmynaija_p.size);
});
Donemmynaija_socket.on("Donemmynaija_clear_board", () => {
  Donemmynaija_ctx.clearRect(0, 0, Donemmynaija_canvas.width, Donemmynaija_canvas.height);
});

// UI Event Listeners
document.getElementById("Donemmynaija_tab_register").addEventListener("click", () => Donemmynaija_setAuthTab("register"));
document.getElementById("Donemmynaija_tab_login").addEventListener("click", () => Donemmynaija_setAuthTab("login"));
document.getElementById("Donemmynaija_logout_btn").addEventListener("click", Donemmynaija_logout);
document.getElementById("Donemmynaija_join_btn").addEventListener("click", Donemmynaija_joinRoom);
document.getElementById("Donemmynaija_share_screen_btn").addEventListener("click", Donemmynaija_toggleScreenShare);

document.getElementById("Donemmynaija_toggle_cam_btn").addEventListener("click", () => {
  if (!Donemmynaija_localStream) return;
  const Donemmynaija_track = Donemmynaija_localStream.getVideoTracks()[0];
  Donemmynaija_track.enabled = !Donemmynaija_track.enabled;
});

document.getElementById("Donemmynaija_toggle_mic_btn").addEventListener("click", () => {
  if (!Donemmynaija_localStream) return;
  const Donemmynaija_track = Donemmynaija_localStream.getAudioTracks()[0];
  Donemmynaija_track.enabled = !Donemmynaija_track.enabled;
});

document.getElementById("Donemmynaija_register_form").addEventListener("submit", async (Donemmynaija_event) => {
  Donemmynaija_event.preventDefault();
  const Donemmynaija_res = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      Donemmynaija_username: document.getElementById("Donemmynaija_reg_username").value,
      Donemmynaija_display_name: document.getElementById("Donemmynaija_reg_display_name").value,
      Donemmynaija_password: document.getElementById("Donemmynaija_reg_password").value
    })
  });
  const Donemmynaija_data = await Donemmynaija_res.json();
  if (!Donemmynaija_res.ok) {
    document.getElementById("Donemmynaija_auth_message").textContent = Donemmynaija_data.error;
    return;
  }
  Donemmynaija_enterWorkspace(Donemmynaija_data);
});

document.getElementById("Donemmynaija_login_form").addEventListener("submit", async (Donemmynaija_event) => {
  Donemmynaija_event.preventDefault();
  const Donemmynaija_res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      Donemmynaija_username: document.getElementById("Donemmynaija_login_username").value,
      Donemmynaija_password: document.getElementById("Donemmynaija_login_password").value
    })
  });
  const Donemmynaija_data = await Donemmynaija_res.json();
  if (!Donemmynaija_res.ok) {
    document.getElementById("Donemmynaija_auth_message").textContent = Donemmynaija_data.error;
    return;
  }
  Donemmynaija_enterWorkspace(Donemmynaija_data);
});

document.getElementById("Donemmynaija_chat_form").addEventListener("submit", (Donemmynaija_event) => {
  Donemmynaija_event.preventDefault();
  const Donemmynaija_input = document.getElementById("Donemmynaija_chat_input");
  Donemmynaija_socket.emit("Donemmynaija_chat_message", {
    Donemmynaija_room: Donemmynaija_activeRoom,
    Donemmynaija_sender: Donemmynaija_currentUser.Donemmynaija_display_name,
    Donemmynaija_text: Donemmynaija_input.value.trim()
  });
  Donemmynaija_input.value = "";
});

document.getElementById("Donemmynaija_file_form").addEventListener("submit", (Donemmynaija_event) => {
  Donemmynaija_event.preventDefault();
  const Donemmynaija_fileInput = document.getElementById("Donemmynaija_file_input");
  const Donemmynaija_file = Donemmynaija_fileInput.files[0];
  if (!Donemmynaija_file) return;

  const Donemmynaija_reader = new FileReader();
  Donemmynaija_reader.onload = () => {
    Donemmynaija_socket.emit("Donemmynaija_share_file", {
      Donemmynaija_room: Donemmynaija_activeRoom,
      Donemmynaija_sender: Donemmynaija_currentUser.Donemmynaija_display_name,
      Donemmynaija_filename: Donemmynaija_file.name,
      Donemmynaija_mime: Donemmynaija_file.type || "application/octet-stream",
      Donemmynaija_dataUrl: Donemmynaija_reader.result
    });
    Donemmynaija_fileInput.value = "";
  };
  Donemmynaija_reader.readAsDataURL(Donemmynaija_file);
});

// Whiteboard mouse events
Donemmynaija_canvas.addEventListener("mousedown", (Donemmynaija_event) => {
  Donemmynaija_isDrawing = true;
  Donemmynaija_lastPoint = Donemmynaija_getCanvasPoint(Donemmynaija_event);
});

Donemmynaija_canvas.addEventListener("mousemove", (Donemmynaija_event) => {
  if (!Donemmynaija_isDrawing) return;
  const Donemmynaija_point = Donemmynaija_getCanvasPoint(Donemmynaija_event);
  const Donemmynaija_color = document.getElementById("Donemmynaija_color_picker").value;
  const Donemmynaija_size = Number(document.getElementById("Donemmynaija_brush_size").value);

  Donemmynaija_drawLine(Donemmynaija_lastPoint.x, Donemmynaija_lastPoint.y, Donemmynaija_point.x, Donemmynaija_point.y, Donemmynaija_color, Donemmynaija_size);
  Donemmynaija_socket.emit("Donemmynaija_draw", {
    Donemmynaija_room: Donemmynaija_activeRoom,
    x0: Donemmynaija_lastPoint.x,
    y0: Donemmynaija_lastPoint.y,
    x1: Donemmynaija_point.x,
    y1: Donemmynaija_point.y,
    color: Donemmynaija_color,
    size: Donemmynaija_size
  });
  Donemmynaija_lastPoint = Donemmynaija_point;
});

window.addEventListener("mouseup", () => {
  Donemmynaija_isDrawing = false;
});

document.getElementById("Donemmynaija_clear_board_btn").addEventListener("click", () => {
  Donemmynaija_ctx.clearRect(0, 0, Donemmynaija_canvas.width, Donemmynaija_canvas.height);
  Donemmynaija_socket.emit("Donemmynaija_clear_board", { Donemmynaija_room: Donemmynaija_activeRoom });
});

// Restore saved session if present
const Donemmynaija_savedSession = localStorage.getItem("Donemmynaija_rt_session");
if (Donemmynaija_savedSession) {
  Donemmynaija_enterWorkspace(JSON.parse(Donemmynaija_savedSession));
}