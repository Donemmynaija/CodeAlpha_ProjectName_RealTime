/**
 * Donemmynaija Real-Time Communication App - Backend Server
 * Developed by Donemmynaija software development / Emmanuel Kolawole Adeyemi
 */

const Donemmynaija_express = require("express");
const Donemmynaija_http = require("http");
const { Server: Donemmynaija_IOServer } = require("socket.io");
const Donemmynaija_sqlite3 = require("sqlite3").verbose();
const Donemmynaija_cors = require("cors");
const Donemmynaija_path = require("path");
const Donemmynaija_crypto = require("crypto");

const Donemmynaija_app = Donemmynaija_express();
const Donemmynaija_server = Donemmynaija_http.createServer(Donemmynaija_app);
const Donemmynaija_io = new Donemmynaija_IOServer(Donemmynaija_server, {
  maxHttpBufferSize: 15 * 1024 * 1024 // Allow up to 15MB encrypted file transfers
});

const Donemmynaija_PORT = process.env.PORT || 3001;
const Donemmynaija_ENC_KEY = Donemmynaija_crypto
  .createHash("sha256")
  .update(process.env.DONEMMYNAIJA_SECRET || "Donemmynaija_Default_Secure_Key_2026")
  .digest();

Donemmynaija_app.use(Donemmynaija_cors());
Donemmynaija_app.use(Donemmynaija_express.json({ limit: "15mb" }));
Donemmynaija_app.use(Donemmynaija_express.static(Donemmynaija_path.join(__dirname, "public")));

// Initialize SQLite database
const Donemmynaija_db = new Donemmynaija_sqlite3.Database("./Donemmynaija_realtime.db", (Donemmynaija_err) => {
  if (Donemmynaija_err) {
    console.error("Database connection error:", Donemmynaija_err.message);
  } else {
    console.log("Connected to Donemmynaija_realtime.db SQLite database.");
  }
});

/**
 * Donemmynaija_initDatabase
 * Creates relational tables for users, active sessions, encrypted messages, and shared files.
 */
function Donemmynaija_initDatabase() {
  Donemmynaija_db.serialize(() => {
    Donemmynaija_db.run(`
      CREATE TABLE IF NOT EXISTS Donemmynaija_users (
        Donemmynaija_id INTEGER PRIMARY KEY AUTOINCREMENT,
        Donemmynaija_username TEXT UNIQUE NOT NULL,
        Donemmynaija_display_name TEXT NOT NULL,
        Donemmynaija_salt TEXT NOT NULL,
        Donemmynaija_password_hash TEXT NOT NULL,
        Donemmynaija_created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    Donemmynaija_db.run(`
      CREATE TABLE IF NOT EXISTS Donemmynaija_sessions (
        Donemmynaija_token TEXT PRIMARY KEY,
        Donemmynaija_user_id INTEGER NOT NULL,
        Donemmynaija_created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (Donemmynaija_user_id) REFERENCES Donemmynaija_users(Donemmynaija_id)
      )
    `);

    Donemmynaija_db.run(`
      CREATE TABLE IF NOT EXISTS Donemmynaija_messages (
        Donemmynaija_id INTEGER PRIMARY KEY AUTOINCREMENT,
        Donemmynaija_room TEXT NOT NULL,
        Donemmynaija_sender TEXT NOT NULL,
        Donemmynaija_ciphertext TEXT NOT NULL,
        Donemmynaija_iv TEXT NOT NULL,
        Donemmynaija_auth_tag TEXT NOT NULL,
        Donemmynaija_created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    Donemmynaija_db.run(`
      CREATE TABLE IF NOT EXISTS Donemmynaija_files (
        Donemmynaija_id INTEGER PRIMARY KEY AUTOINCREMENT,
        Donemmynaija_room TEXT NOT NULL,
        Donemmynaija_sender TEXT NOT NULL,
        Donemmynaija_filename TEXT NOT NULL,
        Donemmynaija_mime TEXT NOT NULL,
        Donemmynaija_ciphertext TEXT NOT NULL,
        Donemmynaija_iv TEXT NOT NULL,
        Donemmynaija_auth_tag TEXT NOT NULL,
        Donemmynaija_created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
  });
}

Donemmynaija_initDatabase();

/**
 * Donemmynaija_hashPassword
 * Securely hashes a password using PBKDF2 with a random salt.
 */
function Donemmynaija_hashPassword(Donemmynaija_password, Donemmynaija_salt = null) {
  const Donemmynaija_finalSalt = Donemmynaija_salt || Donemmynaija_crypto.randomBytes(16).toString("hex");
  const Donemmynaija_hash = Donemmynaija_crypto
    .pbkdf2Sync(Donemmynaija_password, Donemmynaija_finalSalt, 100000, 64, "sha512")
    .toString("hex");
  return { Donemmynaija_salt: Donemmynaija_finalSalt, Donemmynaija_hash };
}

/**
 * Donemmynaija_encryptData
 * Encrypts plaintext strings using AES-256-GCM authenticated encryption.
 */
function Donemmynaija_encryptData(Donemmynaija_plaintext) {
  const Donemmynaija_iv = Donemmynaija_crypto.randomBytes(12);
  const Donemmynaija_cipher = Donemmynaija_crypto.createCipheriv("aes-256-gcm", Donemmynaija_ENC_KEY, Donemmynaija_iv);
  let Donemmynaija_encrypted = Donemmynaija_cipher.update(Donemmynaija_plaintext, "utf8", "base64");
  Donemmynaija_encrypted += Donemmynaija_cipher.final("base64");
  const Donemmynaija_authTag = Donemmynaija_cipher.getAuthTag().toString("base64");
  return {
    Donemmynaija_ciphertext: Donemmynaija_encrypted,
    Donemmynaija_iv: Donemmynaija_iv.toString("base64"),
    Donemmynaija_auth_tag: Donemmynaija_authTag
  };
}

/**
 * Donemmynaija_decryptData
 * Decrypts AES-256-GCM encrypted records back to plaintext.
 */
function Donemmynaija_decryptData(Donemmynaija_ciphertext, Donemmynaija_iv, Donemmynaija_authTag) {
  const Donemmynaija_decipher = Donemmynaija_crypto.createDecipheriv(
    "aes-256-gcm",
    Donemmynaija_ENC_KEY,
    Buffer.from(Donemmynaija_iv, "base64")
  );
  Donemmynaija_decipher.setAuthTag(Buffer.from(Donemmynaija_authTag, "base64"));
  let Donemmynaija_decrypted = Donemmynaija_decipher.update(Donemmynaija_ciphertext, "base64", "utf8");
  Donemmynaija_decrypted += Donemmynaija_decipher.final("utf8");
  return Donemmynaija_decrypted;
}

/**
 * POST /api/auth/register
 * Creates a new user account with a salted PBKDF2 password hash and returns a session token.
 */
Donemmynaija_app.post("/api/auth/register", (Donemmynaija_req, Donemmynaija_res) => {
  const { Donemmynaija_username, Donemmynaija_display_name, Donemmynaija_password } = Donemmynaija_req.body;
  if (!Donemmynaija_username || !Donemmynaija_display_name || !Donemmynaija_password || Donemmynaija_password.length < 4) {
    return Donemmynaija_res.status(400).json({ error: "All fields are required (password min 4 chars)." });
  }

  const Donemmynaija_cleanUser = Donemmynaija_username.trim().toLowerCase();
  const { Donemmynaija_salt, Donemmynaija_hash } = Donemmynaija_hashPassword(Donemmynaija_password);

  Donemmynaija_db.run(
    `INSERT INTO Donemmynaija_users (Donemmynaija_username, Donemmynaija_display_name, Donemmynaija_salt, Donemmynaija_password_hash) VALUES (?, ?, ?, ?)`,
    [Donemmynaija_cleanUser, Donemmynaija_display_name.trim(), Donemmynaija_salt, Donemmynaija_hash],
    function (Donemmynaija_err) {
      if (Donemmynaija_err) {
        if (Donemmynaija_err.message.includes("UNIQUE")) {
          return Donemmynaija_res.status(409).json({ error: "Username already exists." });
        }
        return Donemmynaija_res.status(500).json({ error: Donemmynaija_err.message });
      }

      const Donemmynaija_token = Donemmynaija_crypto.randomBytes(24).toString("hex");
      const Donemmynaija_userId = this.lastID;
      Donemmynaija_db.run(
        `INSERT INTO Donemmynaija_sessions (Donemmynaija_token, Donemmynaija_user_id) VALUES (?, ?)`,
        [Donemmynaija_token, Donemmynaija_userId],
        () => {
          Donemmynaija_res.status(201).json({
            Donemmynaija_token,
            Donemmynaija_user: {
              Donemmynaija_id: Donemmynaija_userId,
              Donemmynaija_username: Donemmynaija_cleanUser,
              Donemmynaija_display_name: Donemmynaija_display_name.trim()
            }
          });
        }
      );
    }
  );
});

/**
 * POST /api/auth/login
 * Verifies user credentials against the stored hash and issues a new session token.
 */
Donemmynaija_app.post("/api/auth/login", (Donemmynaija_req, Donemmynaija_res) => {
  const { Donemmynaija_username, Donemmynaija_password } = Donemmynaija_req.body;
  if (!Donemmynaija_username || !Donemmynaija_password) {
    return Donemmynaija_res.status(400).json({ error: "Username and password are required." });
  }

  Donemmynaija_db.get(
    `SELECT * FROM Donemmynaija_users WHERE Donemmynaija_username = ?`,
    [Donemmynaija_username.trim().toLowerCase()],
    (Donemmynaija_err, Donemmynaija_row) => {
      if (Donemmynaija_err) return Donemmynaija_res.status(500).json({ error: Donemmynaija_err.message });
      if (!Donemmynaija_row) return Donemmynaija_res.status(401).json({ error: "Invalid username or password." });

      const { Donemmynaija_hash } = Donemmynaija_hashPassword(Donemmynaija_password, Donemmynaija_row.Donemmynaija_salt);
      if (Donemmynaija_hash !== Donemmynaija_row.Donemmynaija_password_hash) {
        return Donemmynaija_res.status(401).json({ error: "Invalid username or password." });
      }

      const Donemmynaija_token = Donemmynaija_crypto.randomBytes(24).toString("hex");
      Donemmynaija_db.run(
        `INSERT INTO Donemmynaija_sessions (Donemmynaija_token, Donemmynaija_user_id) VALUES (?, ?)`,
        [Donemmynaija_token, Donemmynaija_row.Donemmynaija_id],
        () => {
          Donemmynaija_res.json({
            Donemmynaija_token,
            Donemmynaija_user: {
              Donemmynaija_id: Donemmynaija_row.Donemmynaija_id,
              Donemmynaija_username: Donemmynaija_row.Donemmynaija_username,
              Donemmynaija_display_name: Donemmynaija_row.Donemmynaija_display_name
            }
          });
        }
      );
    }
  );
});

/**
 * GET /api/rooms/:room/history
 * Returns decrypted chat messages and file metadata for a given room.
 */
Donemmynaija_app.get("/api/rooms/:room/history", (Donemmynaija_req, Donemmynaija_res) => {
  const Donemmynaija_room = Donemmynaija_req.params.room;

  Donemmynaija_db.all(
    `SELECT * FROM Donemmynaija_messages WHERE Donemmynaija_room = ? ORDER BY Donemmynaija_created_at ASC LIMIT 100`,
    [Donemmynaija_room],
    (Donemmynaija_err, Donemmynaija_msgRows) => {
      if (Donemmynaija_err) return Donemmynaija_res.status(500).json({ error: Donemmynaija_err.message });

      const Donemmynaija_messages = Donemmynaija_msgRows.map((Donemmynaija_m) => ({
        Donemmynaija_sender: Donemmynaija_m.Donemmynaija_sender,
        Donemmynaija_text: Donemmynaija_decryptData(
          Donemmynaija_m.Donemmynaija_ciphertext,
          Donemmynaija_m.Donemmynaija_iv,
          Donemmynaija_m.Donemmynaija_auth_tag
        ),
        Donemmynaija_created_at: Donemmynaija_m.Donemmynaija_created_at
      }));

      Donemmynaija_db.all(
        `SELECT Donemmynaija_id, Donemmynaija_sender, Donemmynaija_filename, Donemmynaija_mime, Donemmynaija_created_at
         FROM Donemmynaija_files WHERE Donemmynaija_room = ? ORDER BY Donemmynaija_created_at DESC LIMIT 50`,
        [Donemmynaija_room],
        (Donemmynaija_fErr, Donemmynaija_files) => {
          if (Donemmynaija_fErr) return Donemmynaija_res.status(500).json({ error: Donemmynaija_fErr.message });
          Donemmynaija_res.json({ Donemmynaija_messages, Donemmynaija_files });
        }
      );
    }
  );
});

/**
 * GET /api/files/:id
 * Decrypts and returns a shared file payload by ID.
 */
Donemmynaija_app.get("/api/files/:id", (Donemmynaija_req, Donemmynaija_res) => {
  Donemmynaija_db.get(
    `SELECT * FROM Donemmynaija_files WHERE Donemmynaija_id = ?`,
    [Number(Donemmynaija_req.params.id)],
    (Donemmynaija_err, Donemmynaija_row) => {
      if (Donemmynaija_err) return Donemmynaija_res.status(500).json({ error: Donemmynaija_err.message });
      if (!Donemmynaija_row) return Donemmynaija_res.status(404).json({ error: "File not found." });

      const Donemmynaija_dataUrl = Donemmynaija_decryptData(
        Donemmynaija_row.Donemmynaija_ciphertext,
        Donemmynaija_row.Donemmynaija_iv,
        Donemmynaija_row.Donemmynaija_auth_tag
      );

      Donemmynaija_res.json({
        Donemmynaija_filename: Donemmynaija_row.Donemmynaija_filename,
        Donemmynaija_mime: Donemmynaija_row.Donemmynaija_mime,
        Donemmynaija_dataUrl
      });
    }
  );
});

// Track room members for WebRTC mesh signaling
const Donemmynaija_rooms = {};

/**
 * Socket.io real-time connection handler
 * Coordinates WebRTC signaling, encrypted chat, encrypted file sharing, and whiteboard drawing.
 */
Donemmynaija_io.on("connection", (Donemmynaija_socket) => {
  /**
   * Donemmynaija_join_room
   * Adds the user to a collaboration room and notifies existing peers.
   */
  Donemmynaija_socket.on("Donemmynaija_join_room", ({ Donemmynaija_room, Donemmynaija_displayName }) => {
    Donemmynaija_socket.join(Donemmynaija_room);
    Donemmynaija_socket.data.Donemmynaija_room = Donemmynaija_room;
    Donemmynaija_socket.data.Donemmynaija_displayName = Donemmynaija_displayName;

    if (!Donemmynaija_rooms[Donemmynaija_room]) {
      Donemmynaija_rooms[Donemmynaija_room] = [];
    }

    const Donemmynaija_existingPeers = Donemmynaija_rooms[Donemmynaija_room];
    Donemmynaija_socket.emit("Donemmynaija_existing_peers", Donemmynaija_existingPeers);

    Donemmynaija_rooms[Donemmynaija_room].push({
      Donemmynaija_socketId: Donemmynaija_socket.id,
      Donemmynaija_displayName
    });

    Donemmynaija_socket.to(Donemmynaija_room).emit("Donemmynaija_peer_joined", {
      Donemmynaija_socketId: Donemmynaija_socket.id,
      Donemmynaija_displayName
    });
  });

  // WebRTC Offer / Answer / ICE Candidate forwarding
  Donemmynaija_socket.on("Donemmynaija_signal", ({ Donemmynaija_to, Donemmynaija_signalData }) => {
    Donemmynaija_io.to(Donemmynaija_to).emit("Donemmynaija_signal", {
      Donemmynaija_from: Donemmynaija_socket.id,
      Donemmynaija_displayName: Donemmynaija_socket.data.Donemmynaija_displayName,
      Donemmynaija_signalData
    });
  });

  // Encrypted Chat Message
  Donemmynaija_socket.on("Donemmynaija_chat_message", ({ Donemmynaija_room, Donemmynaija_sender, Donemmynaija_text }) => {
    const Donemmynaija_enc = Donemmynaija_encryptData(Donemmynaija_text);
    Donemmynaija_db.run(
      `INSERT INTO Donemmynaija_messages (Donemmynaija_room, Donemmynaija_sender, Donemmynaija_ciphertext, Donemmynaija_iv, Donemmynaija_auth_tag)
       VALUES (?, ?, ?, ?, ?)`,
      [
        Donemmynaija_room,
        Donemmynaija_sender,
        Donemmynaija_enc.Donemmynaija_ciphertext,
        Donemmynaija_enc.Donemmynaija_iv,
        Donemmynaija_enc.Donemmynaija_auth_tag
      ],
      () => {
        Donemmynaija_io.to(Donemmynaija_room).emit("Donemmynaija_chat_message", {
          Donemmynaija_sender,
          Donemmynaija_text,
          Donemmynaija_created_at: new Date().toISOString()
        });
      }
    );
  });

  // Encrypted File Sharing
  Donemmynaija_socket.on("Donemmynaija_share_file", ({ Donemmynaija_room, Donemmynaija_sender, Donemmynaija_filename, Donemmynaija_mime, Donemmynaija_dataUrl }) => {
    const Donemmynaija_enc = Donemmynaija_encryptData(Donemmynaija_dataUrl);
    Donemmynaija_db.run(
      `INSERT INTO Donemmynaija_files (Donemmynaija_room, Donemmynaija_sender, Donemmynaija_filename, Donemmynaija_mime, Donemmynaija_ciphertext, Donemmynaija_iv, Donemmynaija_auth_tag)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        Donemmynaija_room,
        Donemmynaija_sender,
        Donemmynaija_filename,
        Donemmynaija_mime,
        Donemmynaija_enc.Donemmynaija_ciphertext,
        Donemmynaija_enc.Donemmynaija_iv,
        Donemmynaija_enc.Donemmynaija_auth_tag
      ],
      function () {
        Donemmynaija_io.to(Donemmynaija_room).emit("Donemmynaija_file_shared", {
          Donemmynaija_id: this.lastID,
          Donemmynaija_sender,
          Donemmynaija_filename,
          Donemmynaija_mime,
          Donemmynaija_created_at: new Date().toISOString()
        });
      }
    );
  });

  // Whiteboard drawing sync
  Donemmynaija_socket.on("Donemmynaija_draw", (Donemmynaija_payload) => {
    Donemmynaija_socket.to(Donemmynaija_payload.Donemmynaija_room).emit("Donemmynaija_draw", Donemmynaija_payload);
  });

  Donemmynaija_socket.on("Donemmynaija_clear_board", ({ Donemmynaija_room }) => {
    Donemmynaija_socket.to(Donemmynaija_room).emit("Donemmynaija_clear_board");
  });

  // Handle user disconnect
  Donemmynaija_socket.on("disconnect", () => {
    const Donemmynaija_room = Donemmynaija_socket.data.Donemmynaija_room;
    if (Donemmynaija_room && Donemmynaija_rooms[Donemmynaija_room]) {
      Donemmynaija_rooms[Donemmynaija_room] = Donemmynaija_rooms[Donemmynaija_room].filter(
        (Donemmynaija_p) => Donemmynaija_p.Donemmynaija_socketId !== Donemmynaija_socket.id
      );
      Donemmynaija_socket.to(Donemmynaija_room).emit("Donemmynaija_peer_left", {
        Donemmynaija_socketId: Donemmynaija_socket.id
      });
    }
  });
});

/**
 * Starts the HTTP + Socket.io server.
 */
Donemmynaija_server.listen(Donemmynaija_PORT, () => {
  console.log(`Donemmynaija Real-Time App running at http://localhost:${Donemmynaija_PORT}`);
});