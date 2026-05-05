import React, { useRef, useEffect, useState } from 'react';
import * as tf from '@tensorflow/tfjs';
import * as cocossd from '@tensorflow-models/coco-ssd';
import { motion, AnimatePresence } from 'framer-motion';

const EchoVision = () => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const lastDetectedSet = useRef(""); // Sabhi objects ka string store karega
  
  const [model, setModel] = useState(null);
  const [detectedList, setDetectedList] = useState([]);
  const [isMicActive, setIsMicActive] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [hasStarted, setHasStarted] = useState(false);

  const speak = (text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const msg = new SpeechSynthesisUtterance(text);
    msg.pitch = 1.4;
    msg.rate = 1;
    window.speechSynthesis.speak(msg);
  };

  const processCommand = (text) => {
    const cmd = text.toLowerCase().trim();
    setTranscript(cmd);

    const apps = [
      { names: ["youtube"], url: "https://www.youtube.com" },
      { names: ["instagram", "insta"], url: "instagram://" },
      { names: ["whatsapp", "whats app"], url: "whatsapp://send" },
      { names: ["snapchat", "snap chat"], url: "snapchat://" },
      { names: ["gmail", "email", "mail"], url: "googlegmail://" },
      { names: ["linkedin", "link in"], url: "https://www.linkedin.com" },
      { names: ["github"], url: "https://www.github.com" },
      { names: ["maps", "navigation"], url: "https://maps.google.com" }
    ];

    let opened = false;
    for (const app of apps) {
      if (app.names.some(name => cmd.includes(name))) {
        speak(`Launching ${app.names[0]}.`);
        window.open(app.url, '_blank') || (window.location.href = app.url);
        opened = true;
        break;
      }
    }

    if (!opened) {
      if (cmd.includes("see") || cmd.includes("look") || cmd.includes("what")) {
        speak(detectedList.length > 0 ? `I can see ${detectedList.join(", ")}.` : "I don't see anything clearly.");
      } else if (cmd.includes("time")) {
        speak(`It is ${new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`);
      }
    }
  };

  const initSpeech = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => setIsMicActive(true);
    recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1];
      const text = result[0].transcript;
      if (result.isFinal) processCommand(text);
      else setTranscript(text);
    };
    recognition.onend = () => recognition.start();
    recognition.start();
  };

  const startSystem = async () => {
    setHasStarted(true);
    speak("System activated. Monitoring multiple targets.");
    initSpeech();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: "environment", width: { ideal: 1280 } } 
      });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (e) { alert("Camera access denied."); }
  };

  useEffect(() => {
    const loadModel = async () => {
      await tf.ready();
      const m = await cocossd.load({ base: 'mobilenet_v2' });
      setModel(m);
    };
    loadModel();
  }, []);

  useEffect(() => {
    let id;
    const detect = async () => {
      if (model && videoRef.current && videoRef.current.readyState === 4) {
        const preds = await model.detect(videoRef.current, 6, 0.4); // Max 6 objects
        
        // --- SMART MULTI-OBJECT VOICE LOGIC ---
        const currentItems = [...new Set(preds.map(p => p.class))]; // Unique items only
        setDetectedList(currentItems);

        const itemsString = currentItems.sort().join(",");
        if (itemsString !== lastDetectedSet.current && currentItems.length > 0) {
          // Speak combined sentence
          const speechText = currentItems.length === 1 
            ? `${currentItems[0]} detected.` 
            : `I see ${currentItems.slice(0, -1).join(", ")} and ${currentItems.slice(-1)}.`;
          
          speak(speechText);
          lastDetectedSet.current = itemsString;
        } else if (currentItems.length === 0) {
          lastDetectedSet.current = "";
        }

        const ctx = canvasRef.current.getContext('2d');
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        
        preds.forEach(p => {
          const [x, y, w, h] = p.bbox;
          ctx.strokeStyle = "#fb7185"; 
          ctx.lineWidth = 5;
          ctx.lineJoin = "round";
          ctx.strokeRect(x, y, w, h);
          
          ctx.fillStyle = "#fb7185";
          ctx.font = "bold 20px sans-serif";
          ctx.fillText(p.class.toUpperCase(), x, y > 20 ? y - 10 : 25);
        });
      }
      id = requestAnimationFrame(detect);
    };
    detect();
    return () => cancelAnimationFrame(id);
  }, [model]);

  return (
    <div className="fixed inset-0 bg-[#050505] flex items-center justify-center overflow-hidden font-sans">
      {!hasStarted ? (
        <div className="flex flex-col items-center gap-6">
          <button onClick={startSystem} className="z-50 px-12 py-5 bg-rose-500 text-white rounded-full font-black text-xl shadow-2xl tracking-widest uppercase active:scale-95 transition-transform">
            Activate Viya
          </button>
          <p className="text-rose-200/30 text-[10px] tracking-[0.4em] uppercase">Multi-Target Vision Active</p>
        </div>
      ) : (
        <>
          <video ref={videoRef} autoPlay muted playsInline className="absolute inset-0 w-full h-full object-cover opacity-70" />
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full z-10 pointer-events-none" />

          {/* List of Objects (Cursive) */}
          <div className="absolute top-16 left-0 right-0 flex flex-col items-center z-20 pointer-events-none">
            <AnimatePresence>
              {detectedList.map((item, i) => (
                <motion.div 
                  key={item}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-white text-5xl drop-shadow-lg mb-2"
                  style={{ fontFamily: "'Caveat', cursive" }}
                >
                  {item}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Transcript Display */}
          <div className="absolute bottom-32 z-30 bg-black/40 px-6 py-2 rounded-full border border-white/10 max-w-[80%] text-center">
            <p className="text-white text-sm italic">"{transcript || "Awaiting command..."}"</p>
          </div>

          {/* Mic Visualizer */}
          <div className="absolute bottom-10 z-30">
            <div className="relative w-20 h-20 rounded-full bg-white/5 backdrop-blur-3xl border border-white/20 flex items-center justify-center shadow-2xl">
              <div className="flex gap-1.5 items-center">
                {[1, 2, 3, 4].map(i => (
                  <motion.div 
                    key={i} 
                    animate={isMicActive ? { height: [10, 35, 10] } : { height: 10 }} 
                    transition={{ repeat: Infinity, duration: 0.6, delay: i * 0.1 }}
                    className="w-1.5 bg-rose-500 rounded-full" 
                  />
                ))}
              </div>
            </div>
          </div>
        </>
      )}
      <div className="absolute inset-0 border-10px border-black/20 pointer-events-none z-40" />
    </div>
  );
};

export default EchoVision;