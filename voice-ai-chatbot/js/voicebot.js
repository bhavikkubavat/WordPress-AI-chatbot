document.addEventListener("DOMContentLoaded", function () { 

  const micBtn = document.getElementById("voicebot-mic");
  const stopBtn = document.getElementById("voicebot-stop");
  let chatBody = document.getElementById("voicebot-chat-body");
  const output = document.getElementById("voicebot-output");

  /* STATUS LINE ABOVE OUTPUT */
  let statusLine = document.createElement("div");
  statusLine.id = "voicebot-output-status";
  output.parentNode.insertBefore(statusLine, output);

  let rec = null;
  let isListening = false;
  let isSpeaking = false;
  let stopped = false;

  let userEmail = null;
  let userPhone = null;
  let contactSaved = false;
  let contact = "";

  let lastQuestion = "";

  // control flags
  let expectingContact = false;
  let lastPromptTime = 0;
  const PROMPT_COOLDOWN = 2500;

  function appendChat(role, msg) {
    const div = document.createElement("div");
    div.classList.add("voicebot-msg", role === "user" ? "voicebot-user" : "voicebot-bot");
    div.innerHTML = msg;
    chatBody.appendChild(div);
    chatBody.scrollTop = chatBody.scrollHeight;
  }

  function speakAndMaybeRestart(msg, { restartAfter = true } = {}) {
    return new Promise((resolve) => {
      try { if (rec && isListening) rec.stop(); } catch (e) {}
      isSpeaking = true;

      const u = new SpeechSynthesisUtterance(msg);
      u.lang = "en-IN";

      u.onend = () => {
        isSpeaking = false;
        if (restartAfter && !stopped) {
          setTimeout(() => {
            try { startRecognition(); } catch (e) {}
            resolve();
          }, 700);
        } else {
          resolve();
        }
      };

      speechSynthesis.cancel();
      speechSynthesis.speak(u);

      setTimeout(() => {
        if (isSpeaking) {
          isSpeaking = false;
          if (restartAfter && !stopped) {
            try { startRecognition(); } catch (e) {}
          }
          resolve();
        }
      }, 12000);
    });
  }

  function startRecognition() {
    if (stopped || isListening) return;

    try {
      rec = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
    } catch (err) {
      appendChat("bot", "<em>Your browser does not support speech recognition.</em>");
      return;
    }

    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = false;

    rec.onresult = async (e) => {
      if (stopped) return;

      const last = e.results[e.results.length - 1];
      if (!last.isFinal) return;

      let text = last[0].transcript.trim();
      if (!text || text.length < 1) return;

      if (isSpeaking) return;

      appendChat("user", text);
      statusLine.innerHTML = "<em>⏳ Processing...</em>";

      /* -----------------------------------------
           STOP KEYWORDS ADDED HERE ✔️
      ------------------------------------------ */
      const stopWords = ["stop", "bye", "goodbye", "exit", "quit"];
      let lowerText = text.toLowerCase();

      if (stopWords.some(w => lowerText.includes(w))) {

        stopped = true;
        stopRecognition();
        window.speechSynthesis.cancel();

        // ADD PAUSED INDICATOR INSTEAD OF CLEARING
        appendChat("bot", "<em>Session paused. Tap mic to resume.</em>");
        statusLine.innerHTML = "<em>Paused</em>";

        // RESET VARIABLES FOR NEXT SESSION
        userEmail = null;
        userPhone = null;
        contactSaved = false;
        expectingContact = false;
        lastQuestion = "";
        contact = "";

        return; // *** VERY IMPORTANT ***
      }
      /* -----------------------------------------
            END STOP KEYWORDS CODE
      ------------------------------------------ */

      // CONTACT VALIDATION
      if (expectingContact && !contactSaved) {
        let normalized = text.trim();

        const emailMatch = normalized.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[A-Za-z]{2,}/);
        if (emailMatch) {
          userEmail = emailMatch[0];
          contact = userEmail;
          contactSaved = true;
          expectingContact = false;

          appendChat("bot", `Thank you! Contact saved: ${contact}`);
          await speakAndMaybeRestart("Thank you. Your contact details are saved.");

          if (lastQuestion) await askAPI(lastQuestion);
          return;
        }

        let digits = normalized.replace(/\D/g, "");
        if (/^[6-9]\d{9}$/.test(digits)) {
          userPhone = digits;
          contact = userPhone;
          contactSaved = true;
          expectingContact = false;

          appendChat("bot", `Thank you! Contact saved: ${contact}`);
          await speakAndMaybeRestart("Thank you. Your contact details are saved.");

          if (lastQuestion) await askAPI(lastQuestion);
          return;
        }

        const invalidMsg =
          "That doesn't look like a valid email or 10-digit mobile number. Please provide a valid email or 10-digit mobile number.";
        appendChat("bot", invalidMsg);
        await speakAndMaybeRestart(invalidMsg);
        return;
      }

      lastQuestion = text;
      await askAPI(text);
    };

    rec.onend = () => {
      isListening = false;
      if (!stopped && !isSpeaking) {
        setTimeout(() => {
          try { rec.start(); isListening = true; } catch (e) {}
          statusLine.innerHTML = "<em>🎧 Listening...</em>";
        }, 800);
      }
    };

    try {
      rec.start();
      isListening = true;
      statusLine.innerHTML = "<em>🎧 Listening...</em>";
    } catch (e) {
      console.warn("Could not start recognition:", e);
    }
  }

  function stopRecognition() {
    try { if (rec && isListening) rec.stop(); } catch (e) {}
    isListening = false;
  }

  async function askAPI(question) {
    if (stopped) return;

    const now = Date.now();
    const safeContact = contact || "";

    statusLine.innerHTML = "<em>⏳ Processing...</em>";

    const url = `${voicebot_ajax.rest_url}?text=${encodeURIComponent(question)}&contact=${encodeURIComponent(safeContact)}`;

    try {
      const res = await fetch(url);
      const data = await res.json();
      if (stopped) return;

      if (data.ask === "contact" && !contactSaved) {
        if (now - lastPromptTime < PROMPT_COOLDOWN) return;

        lastPromptTime = now;
        expectingContact = true;

        stopRecognition();
        appendChat("bot", data.message);
        await speakAndMaybeRestart(data.message);
        return;
      }

      const answer = data.answer ?? "Sorry, I cannot answer that.";
      appendChat("bot", answer);

      stopRecognition();
      await speakAndMaybeRestart(answer);
      statusLine.innerHTML = "<em>🎧 Listening...</em>";
      return;

    } catch (err) {
      appendChat("bot", "Error contacting AI.");
      if (!stopped) setTimeout(() => startRecognition(), 700);
    }
  }

  micBtn.addEventListener("click", () => {
    stopped = false;
    if (!isListening && !isSpeaking) startRecognition();
  });

  stopBtn.addEventListener("click", () => {
    stopped = true;
    stopRecognition();
    window.speechSynthesis.cancel();
    isListening = false;
    isSpeaking = false;
    expectingContact = false;
    lastQuestion = "";

    appendChat("bot", "<em>Stopped listening. Click mic to start again.</em>");
    statusLine.innerHTML = "";
  });

  /** CLOSE BUTTON — MINIMIZE & RESTART **/
  document.getElementById("voicebot-close").addEventListener("click", () => {
    stopped = true;
    stopRecognition();
    window.speechSynthesis.cancel();

    // RESET SESSION VARIABLES
    userEmail = null;
    userPhone = null;
    contactSaved = false;
    expectingContact = false;
    lastQuestion = "";
    contact = "";

    // CLEAR CHAT
    chatBody.innerHTML = "";

    // MINIMIZE WIDGET
    const widget = document.getElementById("voicebot-widget");
    widget.style.height = "50px"; // minimized height
    widget.style.width = "50px";  // minimized width
    widget.classList.add("minimized");

    // ADD MINIMIZED ICON
    widget.innerHTML = `<div id="voicebot-minimized-icon" style="text-align:center;cursor:pointer;">💬</div>`;

    // RESTORE FULL CHAT ON CLICK
    document.getElementById("voicebot-minimized-icon").addEventListener("click", () => {
      widget.style.height = "400px"; // original height
      widget.style.width = "300px";  // original width
      widget.classList.remove("minimized");

      widget.innerHTML = `
        <div id="voicebot-chat-body" style="overflow-y:auto;height:calc(100% - 50px);"></div>
        <div id="voicebot-output-status"></div>
      `;
      chatBody = document.getElementById("voicebot-chat-body");
      stopped = false;
      startRecognition();
    });
  });

});