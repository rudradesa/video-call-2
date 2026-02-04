const express = require("express");
const http = require("http");
const cors = require("cors");
const path = require("path");

const app = express();
const server = http.createServer(app);

// Enable CORS
app.use(cors());

if (process.env.NODE_ENV === "production") {
  app.use(express.static(path.join(__dirname, "public")));

  app.get("*", (req, res) => {
    res.sendFile(path.resolve(__dirname, "public", "index.html"));
  });
} else {
  app.get("/", (req, res) => res.send("Hello World"));
}

const io = require("socket.io")(server, {
  cors: {
    origin: "http://localhost:3000", 
    methods: ["GET", "POST"],
  },
});

// Handle socket connections
io.on("connection", (socket) => {
  console.log("New client connected:", socket.id);

  // Send the user's socket ID
  socket.emit("me", socket.id);

  // Handle disconnection
  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
    socket.broadcast.emit("callEnded");
  });

  // Handle user calling another user
  socket.on("callUser", (data) => {
    io.to(data.userToCall).emit("callUser", {
      signal: data.signalData,
      from: data.from,
      name: data.name,
    });
  });

  // Handle answering a call
  socket.on("answerCall", (data) => {
    io.to(data.to).emit("callAccepted", data.signal);
  });

  // Handle microphone toggle
  socket.on("toggleMic", (data) => {
    // Broadcast mic toggle state to the specified user
    io.to(data.to).emit("toggleMic", {
      enabled: data.enabled,
    });
  });

  // Handle video state notification
  socket.on("notifyVideoState", ({ disabled, to }) => {
    io.to(to).emit("notifyVideoState", { disabled });
  });
});

server.listen(5000, () => console.log("Server running on port 5000"));
