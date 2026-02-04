import React, { useEffect, useRef, useState } from "react";
import { CopyToClipboard } from "react-copy-to-clipboard";
import Peer from "simple-peer";
import io from "socket.io-client";
import TextField from "@mui/material/TextField";
import IconButton from "@mui/material/IconButton";
import AssignmentIcon from "@mui/icons-material/Assignment";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faVideo, faVideoSlash, faMicrophone, faMicrophoneSlash, faPhone, faPhoneSlash } from '@fortawesome/free-solid-svg-icons'

import process from 'process/browser';
import img from "./image.png"
import './App.css';

window.process = process;

const socket = io.connect("http://localhost:5000");

function App() {
  const [me, setMe] = useState("");
  const [stream, setStream] = useState(null);
  const [receivingCall, setReceivingCall] = useState(false);
  const [caller, setCaller] = useState("");
  const [callerSignal, setCallerSignal] = useState(null);
  const [callAccepted, setCallAccepted] = useState(false);
  const [idToCall, setIdToCall] = useState("");
  const [callEnded, setCallEnded] = useState(false);
  const [name, setName] = useState("");
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);

  const myVideo = useRef();
  const userVideo = useRef();
  const connectionRef = useRef();

  useEffect(() => {
    document.title = "Dr.online | Video Conference";

    initializeMedia();

    socket.on("me", (id) => {
      setMe(id);
    });

    socket.on("callUser", (data) => {
      setReceivingCall(true);
      setCaller(data.from);
      setName(data.name);
      setCallerSignal(data.signal);
    });

    socket.on("notifyVideoState", (data) => {
      if (userVideo.current && userVideo.current.srcObject) {
        console.log(`Remote user has ${data.disabled ? "disabled" : "enabled"} their video`);
      }
    });

    return () => {
      socket.off("me");
      socket.off("callUser");
      socket.off("notifyVideoState");
    };
  }, []);

  const initializeMedia = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: videoEnabled, 
        audio: audioEnabled 
      });
      
      setStream(mediaStream);
      if (myVideo.current) {
        myVideo.current.srcObject = mediaStream;
      }
    } catch (err) {
      console.error("Error accessing media devices:", err);
      alert("Could not access video. Please check permissions or device settings.");
      
      // Check for available devices even if there's an error
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter((device) => device.kind === "videoinput");
        if (videoDevices.length === 0) {
          alert("No camera found on this device.");
          setVideoEnabled(false);
        }
      } catch (enumError) {
        console.error("Error enumerating devices:", enumError);
      }
    }
  };

  const callUser = (id) => {
    if (!stream) {
      alert("No media stream available. Please check your camera and microphone permissions.");
      return;
    }
    
    const peer = new Peer({
      initiator: true,
      trickle: false,
      stream: stream,
    });
    
    peer.on("signal", (data) => {
      socket.emit("callUser", {
        userToCall: id,
        signalData: data,
        from: me,
        name: name,
      });
    });
    
    peer.on("stream", (remoteStream) => {
      if (userVideo.current) {
        userVideo.current.srcObject = remoteStream;
      }
    });
    
    socket.on("callAccepted", (signal) => {
      setCallAccepted(true);
      peer.signal(signal);
    });
    
    connectionRef.current = peer;
  };

  const answerCall = () => {
    if (!stream) {
      alert("No media stream available. Please check your camera and microphone permissions.");
      return;
    }
    
    setCallAccepted(true);
    const peer = new Peer({
      initiator: false,
      trickle: false,
      stream: stream,
    });

    peer.on("signal", (data) => {
      socket.emit("answerCall", { signal: data, to: caller });
    });
    
    peer.on("stream", (remoteStream) => {
      if (userVideo.current) {
        userVideo.current.srcObject = remoteStream;
      }
    });
    
    peer.signal(callerSignal);
    connectionRef.current = peer;
  };

  const leaveCall = () => {
    setCallEnded(true);
    
    if (connectionRef.current) {
      connectionRef.current.destroy();
    }
    
    // Reset call state
    setCallAccepted(false);
    setReceivingCall(false);
    setIdToCall("");
  };

  const toggleVideo = () => {
    if (!stream) return;
    
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      // Toggle the track's enabled property
      videoTrack.enabled = !videoTrack.enabled;
      
      // Update state to reflect the new status
      setVideoEnabled(videoTrack.enabled);
      
      // Notify peer about video state change
      socket.emit("notifyVideoState", { 
        disabled: !videoTrack.enabled, 
        to: caller || idToCall 
      });
    }
  };
  
  const toggleAudio = () => {
    if (!stream) return;
    
    const audioTrack = stream.getAudioTracks()[0];
    if (audioTrack) {

      audioTrack.enabled = !audioTrack.enabled;
      
      setAudioEnabled(audioTrack.enabled);
      
      socket.emit("toggleMic", {
        enabled: audioTrack.enabled,
        to: caller || idToCall
      });
    }
  };

  useEffect(() => {
    socket.on("toggleMic", (data) => {
      if (userVideo.current && userVideo.current.srcObject) {
        console.log(`Remote user has ${data.enabled ? "unmuted" : "muted"} their mic.`);
      }
    });
  
    return () => {
      socket.off("toggleMic");
    };
  }, []);
  
  return (
    <div className="App">
      <h1>Dr.Online</h1>
      <div className="container">
        <div className="video-container">
          <div className="video">
            {stream ? (
              <>
                <video
                  playsInline
                  muted
                  ref={myVideo}
                  autoPlay
                  style={{ 
                    aspectRatio: "16/9", 
                    backgroundColor: "lightblue",
                    display: videoEnabled ? 'block' : 'none'
                  }}
                />
                {!videoEnabled && (
                  <img
                    src={img}
                    alt="No Video"
                    style={{ aspectRatio: "16/9", backgroundColor: "lightblue" }}
                  />
                )}
              </>
            ) : (
              <img
                src={img}
                alt="No Video"
                style={{ aspectRatio: "16/9", backgroundColor: "lightblue" }}
              />
            )}
          </div>

          <div className="video">
            {callAccepted && !callEnded ? (
              <video
                playsInline
                ref={userVideo}
                autoPlay
                style={{ aspectRatio: "16/9", backgroundColor: "lightblue" }}
              />
            ) : null}
          </div>
        </div>
        <div className="myId">
          <TextField
            id="filled-basic"
            label="Name"
            variant="filled"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <CopyToClipboard text={me}>
            <button variant="contained" color="primary">
              <AssignmentIcon fontSize="large" /> 
            </button>
          </CopyToClipboard>

          <TextField
            id="filled-basic"
            label="ID to call"
            variant="filled"
            value={idToCall}
            onChange={(e) => setIdToCall(e.target.value)}
          />
          <div className="call-button">
            {callAccepted && !callEnded ? (
              <button variant="contained" color="secondary" onClick={leaveCall}>
                <FontAwesomeIcon icon={faPhoneSlash} />
              </button>
            ) : (
              <IconButton 
                color="primary" 
                aria-label="call" 
                onClick={() => callUser(idToCall)}
                disabled={!idToCall || !stream}
              >
                <FontAwesomeIcon icon={faPhone} />
              </IconButton>
            )}
          </div>
          <div className="controls">
            <button 
              onClick={toggleVideo} 
              disabled={!stream || !stream.getVideoTracks().length}
            >
              {videoEnabled ? 
                <FontAwesomeIcon icon={faVideo} /> : 
                <FontAwesomeIcon icon={faVideoSlash} />
              }
            </button>

            <button 
              onClick={toggleAudio}
              disabled={!stream || !stream.getAudioTracks().length}
            >
              {audioEnabled ? 
                <FontAwesomeIcon icon={faMicrophone} /> : 
                <FontAwesomeIcon icon={faMicrophoneSlash} />
              }
            </button>
          </div>
        </div>
        <div>
          {receivingCall && !callAccepted ? (
            <div className="caller">
              <div className="caller-content">
                <h1>{name} is calling</h1>
                <div className="caller-status">
                  Incoming call
                </div>
                <div className="caller-buttons">
                  <button variant="contained" color="primary" onClick={answerCall}>
                    Answer
                  </button>
                  <button onClick={() => setReceivingCall(false)}>
                    Decline
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default App;