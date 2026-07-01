import { useState, useEffect, useRef, useCallback } from "react";

// ─── STORAGE HELPERS ────────────────────────────────────────────────────────
const STORAGE_KEY = "chisel_appointments";
function loadAppointments() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
}
function saveAppointments(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch {}
}

// ─── CLINIC CONFIG ────────────────────────────────────────────────────────────
const CLINIC = {
  name: "Chisel Dental Clinic",
  location: "Koramangala, Bangalore",
  phones: ["080-25524249", "9986560009", "9900370009"],
  email: "chiseldentalclinics@gmail.com",
  hours: "Mon–Sun 9:00 AM – 6:30 PM (Closed Tuesday)",
  services: ["Root Canal Treatment","Dental Implants","Orthodontics / Braces","Invisible Aligners","Cosmetic Smile Design","Crowns & Bridges","Dental Fluorosis Treatment","Early Childhood Caries","General Dentistry"],
};

// ─── FAQ ANSWERS ─────────────────────────────────────────────────────────────
function getFAQAnswer(text) {
  const t = text.toLowerCase();
  if (t.includes("root canal") || t.includes("rct")) return "Root canal treatment is usually painless as it is done under local anesthesia. Most treatments are completed in 2 to 3 sittings depending on the infection. Our MDS specialists ensure a comfortable experience throughout.";
  if (t.includes("brace") || t.includes("aligner") || t.includes("orthodon")) return "Braces treatment typically takes 8 to 10 months. Costs vary by type — from basic metal braces to advanced invisible aligners. We'll recommend the best option after a consultation.";
  if (t.includes("crown") || t.includes("bridge")) return "After a root canal, the tooth becomes weakened. A crown helps protect and strengthen it, restoring full chewing function. It also improves the appearance of the tooth.";
  if (t.includes("implant")) return "Dental implants are titanium posts surgically placed in the jawbone to replace missing teeth. They look, feel, and function like natural teeth. The process usually takes a few months for complete healing.";
  if (t.includes("cost") || t.includes("price") || t.includes("fee") || t.includes("charge")) return "Our pricing is competitive and transparent. Costs vary by treatment — we recommend scheduling a free consultation so our dentists can provide an accurate estimate based on your needs.";
  if (t.includes("hour") || t.includes("time") || t.includes("open") || t.includes("timing")) return "Our clinic is open Monday to Sunday from 9:00 AM to 6:30 PM. We are closed on Tuesdays. You can also reach us at 080-25524249 or 9986560009.";
  if (t.includes("location") || t.includes("address") || t.includes("where")) return "Chisel Dental Clinic is located in Koramangala, Bangalore. It's a modern, state-of-the-art facility with experienced MDS dentists.";
  if (t.includes("service") || t.includes("offer") || t.includes("treatment")) return "We offer complete dental care: Root Canal Treatment, Dental Implants, Braces & Aligners, Cosmetic Smile Design, Crowns & Bridges, Dental Fluorosis Treatment, and General Dentistry — all performed by experienced MDS specialists.";
  if (t.includes("pain") || t.includes("hurt") || t.includes("fear") || t.includes("scared") || t.includes("anxious")) return "We completely understand dental anxiety. Our team is trained to make every visit as comfortable and stress-free as possible. Local anesthesia is used for any procedure that might cause discomfort, so you'll barely feel a thing.";
  if (t.includes("emergency")) return "For dental emergencies, please call us immediately at 9986560009 or 9900370009. We prioritize emergency cases and will fit you in as quickly as possible.";
  return null;
}

// ─── CONVERSATION AI ─────────────────────────────────────────────────────────
function buildSystemPrompt() {
  return `You are a friendly, professional voice assistant for Chisel Dental Clinic in Koramangala, Bangalore.
Your role: answer dental queries, collect patient info, and help book appointments.

CLINIC INFO:
- Open Monday–Sunday 9AM–6:30PM (CLOSED Tuesdays)
- Phone: 080-25524249, 9986560009, 9900370009
- Email: chiseldentalclinics@gmail.com
- Services: Root Canal, Implants, Braces, Aligners, Smile Design, Crowns, Bridges, General Dentistry

RULES:
- Keep responses SHORT (2-3 sentences max for voice)
- Ask ONE question at a time
- Be warm, empathetic, and reassuring
- For appointments: collect name → phone → preferred date → preferred time → confirm
- Never suggest Tuesday appointments
- Always confirm bookings with: "Your appointment is confirmed for [date] at [time]"
- If unsure, offer to connect with clinic staff

RESPONSE FORMAT: Plain conversational text only. No markdown, no lists, no symbols.`;
}

async function callAssistant(messages) {
  const res = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system: buildSystemPrompt(),
      messages,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    return data.error
      ? `I'm sorry, the assistant service returned an error: ${data.error}`
      : "I'm sorry, the assistant service is not connected right now. Please call the clinic at 080-25524249 or try again shortly.";
  }

  return data.reply || "I'm sorry, I couldn't process that. Please try again.";
}

// ─── EXTRACT APPOINTMENT DATA ─────────────────────────────────────────────────
function extractAppointmentData(messages) {
  const fullText = messages.map(m => m.content).join(" ").toLowerCase();
  const data = { id: Date.now(), timestamp: new Date().toISOString(), status: "confirmed" };

  // name
  const nameMatch = fullText.match(/(?:name is|i'm|i am|my name is|this is)\s+([a-z][a-z\s]{1,30})/i);
  if (nameMatch) data.name = nameMatch[1].trim().replace(/\b\w/g, c => c.toUpperCase());

  // phone
  const phoneMatch = fullText.match(/(\b\d[\d\s\-]{8,13}\d\b)/);
  if (phoneMatch) data.phone = phoneMatch[1].replace(/\s/g, "");

  // email
  const emailMatch = fullText.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  if (emailMatch) data.email = emailMatch[0];

  // date
  const months = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
  const dateMatch = fullText.match(/(\d{1,2})\s*(st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/i);
  if (dateMatch) {
    const d = parseInt(dateMatch[1]);
    const m = months.indexOf(dateMatch[3].toLowerCase().slice(0,3)) + 1;
    const y = new Date().getFullYear();
    data.date = `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  }

  // time
  const timeMatch = fullText.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (timeMatch) {
    let h = parseInt(timeMatch[1]);
    const min = timeMatch[2] || "00";
    const ampm = timeMatch[3].toLowerCase();
    if (ampm === "pm" && h !== 12) h += 12;
    if (ampm === "am" && h === 12) h = 0;
    data.time = `${String(h).padStart(2,"0")}:${min}`;
  }

  // treatment
  const treatments = ["root canal","implant","brace","aligner","crown","bridge","cleaning","whitening","cosmetic","smile","fluorosis","general"];
  for (const t of treatments) {
    if (fullText.includes(t)) { data.treatment = t.replace(/\b\w/g,c=>c.toUpperCase()); break; }
  }

  return data;
}

// ─── VOICE HOOK ───────────────────────────────────────────────────────────────
function useVoice({ onTranscript }) {
  const recogRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) { setSupported(true); recogRef.current = new SR(); }
  }, []);

  const startListening = useCallback(() => {
    if (!recogRef.current) return;
    const r = recogRef.current;
    r.continuous = false;
    r.interimResults = false;
    r.lang = "en-IN";
    r.onstart = () => setListening(true);
    r.onend = () => setListening(false);
    r.onresult = e => {
      const transcript = e.results[0][0].transcript;
      onTranscript(transcript);
    };
    r.onerror = () => setListening(false);
    r.start();
  }, [onTranscript]);

  const stopListening = useCallback(() => {
    recogRef.current?.stop();
    setListening(false);
  }, []);

  const speak = useCallback((text) => {
    window.speechSynthesis?.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.rate = 0.9;
    utt.pitch = 1.05;
    const voices = window.speechSynthesis?.getVoices() || [];
    const pref = voices.find(v => v.name.toLowerCase().includes("female") || v.name.includes("Samantha") || v.name.includes("Karen") || v.name.includes("Zira"));
    if (pref) utt.voice = pref;
    window.speechSynthesis?.speak(utt);
  }, []);

  return { supported, listening, startListening, stopListening, speak };
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════════════════════
export default function App() {
  const [view, setView] = useState("home"); // home | assistant | dashboard
  const [appointments, setAppointments] = useState(loadAppointments);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [conversationStarted, setConversationStarted] = useState(false);
  const [selectedAppt, setSelectedAppt] = useState(null);
  const [dashSearch, setDashSearch] = useState("");
  const chatRef = useRef(null);
  const inputRef = useRef(null);

  const addAppointment = useCallback((msgs) => {
    const data = extractAppointmentData(msgs);
    if (data.name || data.phone) {
      setAppointments(prev => {
        const updated = [data, ...prev];
        saveAppointments(updated);
        return updated;
      });
    }
  }, []);

  const { supported, listening, startListening, stopListening, speak } = useVoice({
    onTranscript: (text) => handleSend(text),
  });

  const handleSend = useCallback(async (text) => {
    if (!text.trim()) return;
    const newMessages = [...messages, { role: "user", content: text }];
    setMessages(newMessages);
    setInput("");
    setLoading(true);

    // FAQ shortcut
    const faqAns = getFAQAnswer(text);
    let reply;
    if (faqAns && newMessages.length <= 2) {
      reply = faqAns;
      await new Promise(r => setTimeout(r, 600));
    } else {
      reply = await callAssistant(newMessages);
    }

    const finalMessages = [...newMessages, { role: "assistant", content: reply }];
    setMessages(finalMessages);
    setLoading(false);

    // speak reply
    setSpeaking(true);
    speak(reply);
    setTimeout(() => setSpeaking(false), reply.length * 60 + 500);

    // check if appointment was booked
    const lowerReply = reply.toLowerCase();
    if (lowerReply.includes("confirmed") || lowerReply.includes("appointment is booked") || lowerReply.includes("scheduled")) {
      addAppointment(finalMessages);
    }
  }, [messages, speak, addAppointment]);

  const startConversation = () => {
    setConversationStarted(true);
    const greeting = "Hello! Thank you for calling Chisel Dental Clinic. I'm your virtual assistant. How may I assist you today — are you looking to book an appointment, or do you have a question about our treatments?";
    setMessages([{ role: "assistant", content: greeting }]);
    speak(greeting);
    setSpeaking(true);
    setTimeout(() => setSpeaking(false), greeting.length * 60 + 500);
  };

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const filteredAppts = appointments.filter(a =>
    !dashSearch || (a.name?.toLowerCase().includes(dashSearch.toLowerCase()) ||
    a.phone?.includes(dashSearch) || a.treatment?.toLowerCase().includes(dashSearch.toLowerCase()))
  );

  // ── HOME PAGE ──────────────────────────────────────────────────────────────
  if (view === "home") return (
    <div style={styles.page}>
      <style>{css}</style>
      <nav style={styles.nav}>
        <div style={styles.navLogo}>
          <span style={styles.toothIcon}>🦷</span>
          <span style={styles.navBrand}>CHISEL DENTAL</span>
        </div>
        <div style={styles.navLinks}>
          <button style={styles.navLink} onClick={() => setView("assistant")}>Voice Assistant</button>
          <button style={styles.navLink} onClick={() => setView("dashboard")}>Dashboard</button>
        </div>
      </nav>

      {/* HERO */}
      <section style={styles.hero}>
        <div style={styles.heroGlow1} />
        <div style={styles.heroGlow2} />
        <div style={styles.heroContent}>
          <div style={styles.heroBadge}>✨ AI-Powered Dental Care</div>
          <h1 style={styles.heroTitle}>
            Your Smile,<br />
            <span style={styles.heroAccent}>Our Passion</span>
          </h1>
          <p style={styles.heroSub}>
            World-class dental care in Koramangala, Bangalore.<br />
            Book instantly with our AI Voice Assistant — 24/7.
          </p>
          <div style={styles.heroBtns}>
            <button style={styles.btnPrimary} onClick={() => setView("assistant")}
              onMouseEnter={e => e.currentTarget.style.transform="scale(1.04)"}
              onMouseLeave={e => e.currentTarget.style.transform="scale(1)"}
            >
              🎙️ &nbsp;Talk to Assistant
            </button>
            <button style={styles.btnOutline} onClick={() => setView("dashboard")}
              onMouseEnter={e => e.currentTarget.style.background="rgba(100,220,200,0.1)"}
              onMouseLeave={e => e.currentTarget.style.background="transparent"}
            >
              📊 &nbsp;View Dashboard
            </button>
          </div>
        </div>
        <div style={styles.heroVisual}>
          <div style={styles.orbRing1} className="orbit1" />
          <div style={styles.orbRing2} className="orbit2" />
          <div style={styles.orbCenter}>
            <div style={styles.orbCenterInner}>🦷</div>
            <p style={styles.orbLabel}>AI Voice Assistant</p>
          </div>
          <div style={styles.orbDot1} className="dot-pulse" />
          <div style={styles.orbDot2} className="dot-pulse2" />
          <div style={styles.orbDot3} className="dot-pulse3" />
        </div>
      </section>

      {/* SERVICES */}
      <section style={styles.section}>
        <h2 style={styles.secTitle}>Our Treatments</h2>
        <p style={styles.secSub}>Comprehensive care by experienced MDS specialists</p>
        <div style={styles.servGrid}>
          {[
            { icon:"🔬", name:"Root Canal Treatment", desc:"Painless, 2-3 sitting procedure" },
            { icon:"🦷", name:"Dental Implants", desc:"Permanent, natural-looking teeth" },
            { icon:"😁", name:"Braces & Aligners", desc:"Invisible to traditional options" },
            { icon:"✨", name:"Smile Design", desc:"Cosmetic laminates & veneers" },
            { icon:"👑", name:"Crowns & Bridges", desc:"Protect & restore damaged teeth" },
            { icon:"🧒", name:"Children's Dentistry", desc:"Gentle care for little ones" },
            { icon:"🌟", name:"Fluorosis Treatment", desc:"Restore natural tooth color" },
            { icon:"🏥", name:"General Dentistry", desc:"Cleanings, fillings & more" },
          ].map((s, i) => (
            <div key={i} style={styles.servCard}
              onMouseEnter={e => { e.currentTarget.style.transform="translateY(-6px)"; e.currentTarget.style.borderColor="rgba(100,220,200,0.5)"; }}
              onMouseLeave={e => { e.currentTarget.style.transform="translateY(0)"; e.currentTarget.style.borderColor="rgba(100,220,200,0.15)"; }}
            >
              <div style={styles.servIcon}>{s.icon}</div>
              <h3 style={styles.servName}>{s.name}</h3>
              <p style={styles.servDesc}>{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* WHY US */}
      <section style={{...styles.section, background:"rgba(100,220,200,0.04)", borderRadius:24, margin:"0 24px 60px"}}>
        <h2 style={styles.secTitle}>Why Chisel Dental?</h2>
        <div style={styles.whyGrid}>
          {[
            { icon:"🏆", t:"Expert MDS Specialists", d:"Board-certified dentists with years of experience" },
            { icon:"🤖", t:"AI Voice Assistant", d:"Book appointments and get answers 24/7" },
            { icon:"🧼", t:"Sterilized Environment", d:"State-of-the-art hygiene protocols" },
            { icon:"💰", t:"Cost-Effective", d:"Quality care without breaking the bank" },
            { icon:"🕘", t:"Flexible Hours", d:"Open 7 days a week, 9 AM–6:30 PM" },
            { icon:"❤️", t:"Patient-First Care", d:"Compassionate, anxiety-free experience" },
          ].map((w, i) => (
            <div key={i} style={styles.whyCard}>
              <span style={styles.whyIcon}>{w.icon}</span>
              <div>
                <h4 style={styles.whyTitle}>{w.t}</h4>
                <p style={styles.whyDesc}>{w.d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CONTACT */}
      <section style={styles.section}>
        <h2 style={styles.secTitle}>Contact Us</h2>
        <div style={styles.contactRow}>
          {[
            { icon:"📍", label:"Location", val:"Koramangala, Bangalore" },
            { icon:"📞", label:"Phone", val:"080-25524249 / 9986560009" },
            { icon:"✉️", label:"Email", val:"chiseldentalclinics@gmail.com" },
            { icon:"🕘", label:"Hours", val:"Mon–Sun 9AM–6:30PM (Closed Tue)" },
          ].map((c, i) => (
            <div key={i} style={styles.contactCard}>
              <span style={styles.contactIcon}>{c.icon}</span>
              <div>
                <p style={styles.contactLabel}>{c.label}</p>
                <p style={styles.contactVal}>{c.val}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer style={styles.footer}>
        <span style={styles.toothIcon}>🦷</span> Chisel Dental Clinic — Koramangala, Bangalore &nbsp;·&nbsp; All rights reserved 2025
      </footer>
    </div>
  );

  // ── VOICE ASSISTANT PAGE ───────────────────────────────────────────────────
  if (view === "assistant") return (
    <div style={styles.page}>
      <style>{css}</style>
      <nav style={styles.nav}>
        <div style={styles.navLogo}>
          <span style={styles.toothIcon}>🦷</span>
          <span style={styles.navBrand}>CHISEL DENTAL</span>
        </div>
        <div style={styles.navLinks}>
          <button style={styles.navLink} onClick={() => setView("home")}>Home</button>
          <button style={styles.navLink} onClick={() => setView("dashboard")}>Dashboard</button>
        </div>
      </nav>

      <div style={styles.assistantPage}>
        {/* LEFT PANEL */}
        <div style={styles.assistantLeft}>
          <div style={styles.avatarWrap}>
            <div style={{...styles.avatarRing, animation: speaking ? "ripple 1.2s infinite" : "none"}} />
            <div style={{...styles.avatarRing2, animation: speaking ? "ripple 1.6s infinite 0.3s" : "none"}} />
            <div style={styles.avatar} className={speaking ? "speaking-bob" : ""}>
              <div style={styles.avatarFace}>🦷</div>
              {speaking && <div style={styles.speakingDots}>
                <span className="dot-a" /><span className="dot-b" /><span className="dot-c" />
              </div>}
            </div>
          </div>
          <h2 style={styles.avName}>Dental AI Assistant</h2>
          <p style={styles.avStatus}>{speaking ? "🔊 Speaking..." : listening ? "🎙️ Listening..." : conversationStarted ? "✅ Ready" : "Tap to Start"}</p>
          <div style={styles.avInfo}>
            <p style={styles.avInfoLine}>📍 Koramangala, Bangalore</p>
            <p style={styles.avInfoLine}>⏰ Mon–Sun · 9AM–6:30PM</p>
            <p style={styles.avInfoLine}>📞 080-25524249</p>
          </div>

          {!conversationStarted ? (
            <button style={styles.startBtn} onClick={startConversation}
              onMouseEnter={e => e.currentTarget.style.transform="scale(1.05)"}
              onMouseLeave={e => e.currentTarget.style.transform="scale(1)"}
            >
              🎙️ Start Conversation
            </button>
          ) : (
            <button
              style={{...styles.micBtn, background: listening ? "rgba(255,80,80,0.2)" : "rgba(100,220,200,0.15)", borderColor: listening ? "#ff5050" : "#64dcc8"}}
              onClick={listening ? stopListening : startListening}
              onMouseEnter={e => e.currentTarget.style.transform="scale(1.08)"}
              onMouseLeave={e => e.currentTarget.style.transform="scale(1)"}
            >
              {listening ? "⏹ Stop" : "🎙️ Speak"}
            </button>
          )}
          {!supported && <p style={styles.noVoice}>⚠️ Voice not supported — use text input</p>}
        </div>

        {/* RIGHT CHAT PANEL */}
        <div style={styles.chatPanel}>
          <div style={styles.chatHeader}>
            <h3 style={styles.chatTitle}>Conversation</h3>
            <button style={styles.clearBtn} onClick={() => { setMessages([]); setConversationStarted(false); window.speechSynthesis?.cancel(); }}>Clear</button>
          </div>

          <div style={styles.chatBody} ref={chatRef}>
            {!conversationStarted && (
              <div style={styles.chatEmpty}>
                <p style={styles.chatEmptyIcon}>💬</p>
                <p style={styles.chatEmptyText}>Start the conversation to chat with our AI dental assistant</p>
                <p style={styles.chatEmptySub}>You can speak or type your questions</p>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} style={{...styles.msgWrap, justifyContent: m.role === "user" ? "flex-end" : "flex-start"}}>
                {m.role === "assistant" && <div style={styles.msgAvatar}>🦷</div>}
                <div style={{
                  ...styles.msgBubble,
                  background: m.role === "user" ? "linear-gradient(135deg,#64dcc8,#4ab8a4)" : "rgba(255,255,255,0.06)",
                  color: m.role === "user" ? "#0a1628" : "#e8f4f2",
                  borderRadius: m.role === "user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                }}>
                  {m.content}
                </div>
                {m.role === "user" && <div style={styles.msgAvatarUser}>👤</div>}
              </div>
            ))}
            {loading && (
              <div style={{...styles.msgWrap, justifyContent: "flex-start"}}>
                <div style={styles.msgAvatar}>🦷</div>
                <div style={{...styles.msgBubble, background:"rgba(255,255,255,0.06)"}}>
                  <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
                </div>
              </div>
            )}
          </div>

          <div style={styles.chatInputRow}>
            <input
              ref={inputRef}
              style={styles.chatInput}
              placeholder="Type your message here..."
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && !loading && handleSend(input)}
              onFocus={e => e.target.style.borderColor="#64dcc8"}
              onBlur={e => e.target.style.borderColor="rgba(100,220,200,0.2)"}
              disabled={loading || !conversationStarted}
            />
            <button
              style={{...styles.sendBtn, opacity: (!input.trim() || loading || !conversationStarted) ? 0.4 : 1}}
              onClick={() => handleSend(input)}
              disabled={!input.trim() || loading || !conversationStarted}
            >↑</button>
          </div>
          {!conversationStarted && <p style={styles.startHint}>👆 Press "Start Conversation" to begin</p>}
        </div>
      </div>
    </div>
  );

  // ── DASHBOARD ──────────────────────────────────────────────────────────────
  if (view === "dashboard") {
    const total = appointments.length;
    const today = new Date().toISOString().split("T")[0];
    const todayCount = appointments.filter(a => a.date === today).length;
    const treatments = {};
    appointments.forEach(a => { if(a.treatment) treatments[a.treatment] = (treatments[a.treatment]||0)+1; });
    const topTreatment = Object.entries(treatments).sort((a,b)=>b[1]-a[1])[0]?.[0] || "—";

    return (
      <div style={styles.page}>
        <style>{css}</style>
        <nav style={styles.nav}>
          <div style={styles.navLogo}>
            <span style={styles.toothIcon}>🦷</span>
            <span style={styles.navBrand}>CHISEL DENTAL</span>
          </div>
          <div style={styles.navLinks}>
            <button style={styles.navLink} onClick={() => setView("home")}>Home</button>
            <button style={styles.navLink} onClick={() => setView("assistant")}>Voice Assistant</button>
          </div>
        </nav>

        <div style={styles.dashPage}>
          <div style={styles.dashHeader}>
            <div>
              <h1 style={styles.dashTitle}>Patient Dashboard</h1>
              <p style={styles.dashSub}>All appointments and patient data collected by the AI assistant</p>
            </div>
            <button style={styles.btnPrimary} onClick={() => setView("assistant")}
              onMouseEnter={e=>e.currentTarget.style.transform="scale(1.04)"}
              onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}
            >🎙️ New Appointment</button>
          </div>

          {/* STATS */}
          <div style={styles.statsRow}>
            {[
              { label:"Total Appointments", val: total, icon:"📅", color:"#64dcc8" },
              { label:"Today's Appointments", val: todayCount, icon:"🗓️", color:"#a78bfa" },
              { label:"Top Treatment", val: topTreatment, icon:"🔬", color:"#f9a825" },
              { label:"Patients This Month", val: appointments.filter(a => a.timestamp?.startsWith(new Date().toISOString().slice(0,7))).length, icon:"👥", color:"#f06292" },
            ].map((s, i) => (
              <div key={i} style={styles.statCard}
                onMouseEnter={e=>e.currentTarget.style.transform="translateY(-4px)"}
                onMouseLeave={e=>e.currentTarget.style.transform="translateY(0)"}
              >
                <span style={{...styles.statIcon, color: s.color}}>{s.icon}</span>
                <div>
                  <p style={{...styles.statVal, color: s.color}}>{s.val}</p>
                  <p style={styles.statLabel}>{s.label}</p>
                </div>
              </div>
            ))}
          </div>

          {/* TABLE */}
          <div style={styles.tableCard}>
            <div style={styles.tableHeader}>
              <h3 style={styles.tableTitle}>Appointments</h3>
              <input
                style={styles.searchBox}
                placeholder="🔍  Search by name, phone, treatment..."
                value={dashSearch}
                onChange={e => setDashSearch(e.target.value)}
                onFocus={e=>e.target.style.borderColor="#64dcc8"}
                onBlur={e=>e.target.style.borderColor="rgba(100,220,200,0.2)"}
              />
            </div>

            {filteredAppts.length === 0 ? (
              <div style={styles.emptyTable}>
                <p style={{fontSize:48}}>📋</p>
                <p style={styles.emptyText}>{appointments.length === 0 ? "No appointments yet. Start the voice assistant to book one!" : "No results match your search."}</p>
              </div>
            ) : (
              <div style={{overflowX:"auto"}}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      {["#","Name","Phone","Email","Date","Time","Treatment","Status","Booked At"].map(h => (
                        <th key={h} style={styles.th}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAppts.map((a, i) => (
                      <tr key={a.id} style={styles.tr}
                        onMouseEnter={e=>e.currentTarget.style.background="rgba(100,220,200,0.06)"}
                        onMouseLeave={e=>e.currentTarget.style.background="transparent"}
                        onClick={() => setSelectedAppt(a)}
                      >
                        <td style={styles.td}>{i+1}</td>
                        <td style={{...styles.td, fontWeight:600, color:"#e8f4f2"}}>{a.name || "—"}</td>
                        <td style={styles.td}>{a.phone || "—"}</td>
                        <td style={styles.td}>{a.email || "—"}</td>
                        <td style={styles.td}>{a.date ? new Date(a.date+"T12:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}) : "—"}</td>
                        <td style={styles.td}>{a.time ? (() => { const [h,m]=a.time.split(":"); const hr=parseInt(h); return `${hr>12?hr-12:hr||12}:${m} ${hr>=12?"PM":"AM"}`; })() : "—"}</td>
                        <td style={styles.td}><span style={styles.treatBadge}>{a.treatment || "General"}</span></td>
                        <td style={styles.td}><span style={styles.statusBadge}>✅ {a.status || "confirmed"}</span></td>
                        <td style={styles.td}>{new Date(a.timestamp).toLocaleString("en-IN",{dateStyle:"short",timeStyle:"short"})}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* DETAIL MODAL */}
        {selectedAppt && (
          <div style={styles.modalOverlay} onClick={() => setSelectedAppt(null)}>
            <div style={styles.modal} onClick={e => e.stopPropagation()}>
              <button style={styles.modalClose} onClick={() => setSelectedAppt(null)}>✕</button>
              <h3 style={styles.modalTitle}>Patient Details</h3>
              <div style={styles.modalGrid}>
                {[
                  ["Full Name", selectedAppt.name || "—"],
                  ["Phone", selectedAppt.phone || "—"],
                  ["Email", selectedAppt.email || "—"],
                  ["Appointment Date", selectedAppt.date ? new Date(selectedAppt.date+"T12:00").toLocaleDateString("en-IN",{weekday:"long",day:"2-digit",month:"long",year:"numeric"}) : "—"],
                  ["Appointment Time", selectedAppt.time ? (() => { const [h,m]=selectedAppt.time.split(":"); const hr=parseInt(h); return `${hr>12?hr-12:hr||12}:${m} ${hr>=12?"PM":"AM"}`; })() : "—"],
                  ["Treatment", selectedAppt.treatment || "General Dentistry"],
                  ["Status", selectedAppt.status || "confirmed"],
                  ["Booked At", new Date(selectedAppt.timestamp).toLocaleString("en-IN")],
                ].map(([k,v]) => (
                  <div key={k} style={styles.modalRow}>
                    <span style={styles.modalKey}>{k}</span>
                    <span style={styles.modalVal}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════════════════════════════
const C = {
  bg: "#050d1a",
  bg2: "#081221",
  surface: "#0d1e30",
  border: "rgba(100,220,200,0.15)",
  teal: "#64dcc8",
  tealD: "#4ab8a4",
  text: "#e8f4f2",
  sub: "#8bb5ae",
  white: "#ffffff",
};

const styles = {
  page: { minHeight:"100vh", background:C.bg, color:C.text, fontFamily:"'DM Sans', 'Segoe UI', sans-serif", overflowX:"hidden" },
  nav: { display:"flex", justifyContent:"space-between", alignItems:"center", padding:"18px 40px", borderBottom:`1px solid ${C.border}`, background:"rgba(5,13,26,0.95)", backdropFilter:"blur(20px)", position:"sticky", top:0, zIndex:100 },
  navLogo: { display:"flex", alignItems:"center", gap:10 },
  toothIcon: { fontSize:24 },
  navBrand: { fontFamily:"'Playfair Display',serif", fontSize:20, fontWeight:700, letterSpacing:2, color:C.teal },
  navLinks: { display:"flex", gap:8 },
  navLink: { background:"transparent", border:`1px solid ${C.border}`, color:C.sub, borderRadius:20, padding:"8px 20px", cursor:"pointer", fontSize:13, transition:"all .2s", fontFamily:"inherit" },

  hero: { position:"relative", display:"flex", alignItems:"center", justifyContent:"space-between", padding:"100px 80px 80px", minHeight:"85vh", overflow:"hidden" },
  heroGlow1: { position:"absolute", top:-200, left:-200, width:600, height:600, background:"radial-gradient(circle,rgba(100,220,200,0.12) 0%,transparent 70%)", pointerEvents:"none" },
  heroGlow2: { position:"absolute", bottom:-100, right:-100, width:500, height:500, background:"radial-gradient(circle,rgba(100,220,200,0.07) 0%,transparent 70%)", pointerEvents:"none" },
  heroContent: { flex:1, maxWidth:560, position:"relative", zIndex:1 },
  heroBadge: { display:"inline-block", background:"rgba(100,220,200,0.12)", border:`1px solid rgba(100,220,200,0.3)`, color:C.teal, borderRadius:20, padding:"6px 18px", fontSize:13, marginBottom:24 },
  heroTitle: { fontFamily:"'Playfair Display',serif", fontSize:"clamp(40px,5vw,72px)", lineHeight:1.1, fontWeight:800, margin:"0 0 20px", color:C.white },
  heroAccent: { color:C.teal, fontStyle:"italic" },
  heroSub: { fontSize:17, color:C.sub, lineHeight:1.7, marginBottom:40 },
  heroBtns: { display:"flex", gap:16, flexWrap:"wrap" },
  btnPrimary: { background:`linear-gradient(135deg,${C.teal},${C.tealD})`, color:"#0a1628", border:"none", borderRadius:12, padding:"14px 32px", fontSize:15, fontWeight:700, cursor:"pointer", transition:"transform .2s, box-shadow .2s", boxShadow:"0 4px 20px rgba(100,220,200,0.3)", fontFamily:"inherit" },
  btnOutline: { background:"transparent", color:C.teal, border:`1.5px solid ${C.teal}`, borderRadius:12, padding:"13px 28px", fontSize:15, fontWeight:600, cursor:"pointer", transition:"all .2s", fontFamily:"inherit" },

  heroVisual: { position:"relative", width:380, height:380, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center" },
  orbRing1: { position:"absolute", width:340, height:340, border:`1.5px solid rgba(100,220,200,0.2)`, borderRadius:"50%" },
  orbRing2: { position:"absolute", width:260, height:260, border:`1px dashed rgba(100,220,200,0.15)`, borderRadius:"50%" },
  orbCenter: { position:"relative", zIndex:2, display:"flex", flexDirection:"column", alignItems:"center", gap:8 },
  orbCenterInner: { fontSize:80, filter:"drop-shadow(0 0 20px rgba(100,220,200,0.5))" },
  orbLabel: { fontSize:13, color:C.teal, fontWeight:600, letterSpacing:1 },
  orbDot1: { position:"absolute", top:20, right:60, width:12, height:12, background:C.teal, borderRadius:"50%" },
  orbDot2: { position:"absolute", bottom:40, left:40, width:8, height:8, background:"#a78bfa", borderRadius:"50%" },
  orbDot3: { position:"absolute", top:90, left:20, width:10, height:10, background:"#f9a825", borderRadius:"50%" },

  section: { padding:"60px 60px" },
  secTitle: { fontFamily:"'Playfair Display',serif", fontSize:36, fontWeight:700, textAlign:"center", marginBottom:10, color:C.white },
  secSub: { textAlign:"center", color:C.sub, marginBottom:48, fontSize:15 },
  servGrid: { display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))", gap:20 },
  servCard: { background:C.surface, border:`1px solid ${C.border}`, borderRadius:16, padding:"28px 22px", transition:"all .3s", cursor:"default" },
  servIcon: { fontSize:36, marginBottom:14 },
  servName: { fontWeight:700, fontSize:15, marginBottom:6, color:C.white },
  servDesc: { color:C.sub, fontSize:13, lineHeight:1.5 },
  whyGrid: { display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))", gap:20 },
  whyCard: { display:"flex", alignItems:"flex-start", gap:16, padding:"20px 24px", background:C.surface, borderRadius:14, border:`1px solid ${C.border}` },
  whyIcon: { fontSize:28, flexShrink:0 },
  whyTitle: { fontWeight:700, fontSize:15, marginBottom:4, color:C.white },
  whyDesc: { color:C.sub, fontSize:13 },
  contactRow: { display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(240px,1fr))", gap:16 },
  contactCard: { display:"flex", alignItems:"center", gap:16, background:C.surface, border:`1px solid ${C.border}`, borderRadius:14, padding:"20px 22px" },
  contactIcon: { fontSize:28 },
  contactLabel: { color:C.sub, fontSize:12, marginBottom:4 },
  contactVal: { color:C.text, fontSize:14, fontWeight:600 },
  footer: { textAlign:"center", padding:"24px", borderTop:`1px solid ${C.border}`, color:C.sub, fontSize:13 },

  // ASSISTANT
  assistantPage: { display:"flex", gap:0, minHeight:"calc(100vh - 64px)" },
  assistantLeft: { width:320, background:C.bg2, borderRight:`1px solid ${C.border}`, display:"flex", flexDirection:"column", alignItems:"center", padding:"40px 24px", gap:16, flexShrink:0 },
  avatarWrap: { position:"relative", width:140, height:140, display:"flex", alignItems:"center", justifyContent:"center", margin:"10px 0 6px" },
  avatarRing: { position:"absolute", width:140, height:140, border:`2px solid rgba(100,220,200,0.4)`, borderRadius:"50%", animation:"ripple 1.5s infinite" },
  avatarRing2: { position:"absolute", width:170, height:170, border:`1px solid rgba(100,220,200,0.2)`, borderRadius:"50%", animation:"ripple 2s infinite 0.4s" },
  avatar: { width:110, height:110, background:`linear-gradient(135deg,rgba(100,220,200,0.2),rgba(100,220,200,0.05))`, border:`2px solid rgba(100,220,200,0.4)`, borderRadius:"50%", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:4, position:"relative", zIndex:1 },
  avatarFace: { fontSize:44 },
  speakingDots: { display:"flex", gap:3 },
  avName: { fontSize:18, fontWeight:700, fontFamily:"'Playfair Display',serif", color:C.white, margin:0 },
  avStatus: { fontSize:13, color:C.teal, margin:0 },
  avInfo: { background:C.surface, border:`1px solid ${C.border}`, borderRadius:12, padding:"14px 18px", width:"100%", display:"flex", flexDirection:"column", gap:8 },
  avInfoLine: { fontSize:12, color:C.sub },
  startBtn: { width:"100%", background:`linear-gradient(135deg,${C.teal},${C.tealD})`, color:"#0a1628", border:"none", borderRadius:12, padding:"14px", fontSize:15, fontWeight:700, cursor:"pointer", transition:"transform .2s", fontFamily:"inherit" },
  micBtn: { width:"100%", border:"1.5px solid", borderRadius:12, padding:"13px", fontSize:15, fontWeight:700, cursor:"pointer", transition:"all .2s", fontFamily:"inherit", color:C.text },
  noVoice: { fontSize:12, color:"#f9a825", textAlign:"center" },

  chatPanel: { flex:1, display:"flex", flexDirection:"column", maxWidth:"calc(100vw - 320px)" },
  chatHeader: { display:"flex", justifyContent:"space-between", alignItems:"center", padding:"18px 28px", borderBottom:`1px solid ${C.border}` },
  chatTitle: { fontFamily:"'Playfair Display',serif", fontSize:20, fontWeight:700, margin:0, color:C.white },
  clearBtn: { background:"rgba(255,100,100,0.1)", border:"1px solid rgba(255,100,100,0.3)", color:"#ff8080", borderRadius:8, padding:"6px 16px", cursor:"pointer", fontSize:13, fontFamily:"inherit" },
  chatBody: { flex:1, overflowY:"auto", padding:"24px 28px", display:"flex", flexDirection:"column", gap:16, minHeight:400 },
  chatEmpty: { flex:1, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:12, opacity:.5 },
  chatEmptyIcon: { fontSize:56 },
  chatEmptyText: { fontSize:16, fontWeight:600, color:C.text, textAlign:"center" },
  chatEmptySub: { fontSize:13, color:C.sub },
  msgWrap: { display:"flex", gap:10, alignItems:"flex-end" },
  msgAvatar: { width:36, height:36, background:"rgba(100,220,200,0.1)", border:`1px solid rgba(100,220,200,0.3)`, borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, flexShrink:0 },
  msgAvatarUser: { width:36, height:36, background:"rgba(100,220,200,0.2)", borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, flexShrink:0 },
  msgBubble: { maxWidth:"68%", padding:"12px 16px", fontSize:14, lineHeight:1.6, wordBreak:"break-word", boxShadow:"0 2px 12px rgba(0,0,0,0.2)" },
  chatInputRow: { display:"flex", gap:12, padding:"18px 28px", borderTop:`1px solid ${C.border}` },
  chatInput: { flex:1, background:"rgba(255,255,255,0.04)", border:`1.5px solid rgba(100,220,200,0.2)`, borderRadius:12, padding:"12px 18px", color:C.text, fontSize:14, outline:"none", fontFamily:"inherit", transition:"border-color .2s" },
  sendBtn: { width:46, height:46, background:`linear-gradient(135deg,${C.teal},${C.tealD})`, color:"#0a1628", border:"none", borderRadius:12, fontSize:20, fontWeight:900, cursor:"pointer", transition:"opacity .2s", flexShrink:0 },
  startHint: { textAlign:"center", color:C.sub, fontSize:12, paddingBottom:12 },

  // DASHBOARD
  dashPage: { padding:"40px 48px", maxWidth:1400 },
  dashHeader: { display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:40 },
  dashTitle: { fontFamily:"'Playfair Display',serif", fontSize:36, fontWeight:800, margin:0, color:C.white },
  dashSub: { color:C.sub, marginTop:8, fontSize:14 },
  statsRow: { display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(210px,1fr))", gap:16, marginBottom:32 },
  statCard: { background:C.surface, border:`1px solid ${C.border}`, borderRadius:16, padding:"22px 24px", display:"flex", gap:16, alignItems:"center", transition:"transform .2s", cursor:"default" },
  statIcon: { fontSize:32 },
  statVal: { fontSize:28, fontWeight:800, lineHeight:1 },
  statLabel: { color:C.sub, fontSize:12, marginTop:4 },
  tableCard: { background:C.surface, border:`1px solid ${C.border}`, borderRadius:18, overflow:"hidden" },
  tableHeader: { display:"flex", justifyContent:"space-between", alignItems:"center", padding:"20px 24px", borderBottom:`1px solid ${C.border}` },
  tableTitle: { fontFamily:"'Playfair Display',serif", fontSize:20, fontWeight:700, margin:0, color:C.white },
  searchBox: { background:"rgba(255,255,255,0.04)", border:`1.5px solid rgba(100,220,200,0.2)`, borderRadius:10, padding:"9px 16px", color:C.text, fontSize:13, outline:"none", width:280, fontFamily:"inherit", transition:"border-color .2s" },
  table: { width:"100%", borderCollapse:"collapse", minWidth:700 },
  th: { padding:"12px 16px", textAlign:"left", fontSize:11, fontWeight:700, color:C.sub, textTransform:"uppercase", letterSpacing:1, borderBottom:`1px solid ${C.border}`, whiteSpace:"nowrap" },
  tr: { transition:"background .15s", cursor:"pointer" },
  td: { padding:"14px 16px", fontSize:13, color:C.sub, borderBottom:`1px solid rgba(100,220,200,0.07)`, whiteSpace:"nowrap" },
  treatBadge: { background:"rgba(167,139,250,0.15)", color:"#a78bfa", border:"1px solid rgba(167,139,250,0.3)", borderRadius:6, padding:"3px 10px", fontSize:11, fontWeight:600 },
  statusBadge: { background:"rgba(100,220,200,0.1)", color:C.teal, border:`1px solid rgba(100,220,200,0.3)`, borderRadius:6, padding:"3px 10px", fontSize:11, fontWeight:600 },
  emptyTable: { textAlign:"center", padding:"60px 24px", opacity:.5 },
  emptyText: { color:C.sub, fontSize:15 },

  modalOverlay: { position:"fixed", inset:0, background:"rgba(5,13,26,0.85)", backdropFilter:"blur(8px)", zIndex:200, display:"flex", alignItems:"center", justifyContent:"center", padding:20 },
  modal: { background:"#0d1e30", border:`1px solid rgba(100,220,200,0.25)`, borderRadius:20, padding:"36px 40px", width:"100%", maxWidth:540, position:"relative" },
  modalClose: { position:"absolute", top:18, right:18, background:"transparent", border:"1px solid rgba(255,255,255,0.15)", color:C.sub, borderRadius:8, width:32, height:32, cursor:"pointer", fontSize:14, fontFamily:"inherit" },
  modalTitle: { fontFamily:"'Playfair Display',serif", fontSize:24, fontWeight:700, marginBottom:24, color:C.white },
  modalGrid: { display:"flex", flexDirection:"column", gap:14 },
  modalRow: { display:"flex", justifyContent:"space-between", borderBottom:`1px solid rgba(100,220,200,0.08)`, paddingBottom:12 },
  modalKey: { color:C.sub, fontSize:13 },
  modalVal: { color:C.text, fontSize:13, fontWeight:600, textAlign:"right", maxWidth:"60%" },
};

// ─── CSS ANIMATIONS ───────────────────────────────────────────────────────────
const css = `
@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;0,800;1,700&family=DM+Sans:wght@400;500;600;700&display=swap');
*{box-sizing:border-box;margin:0;padding:0;}
::-webkit-scrollbar{width:6px;}
::-webkit-scrollbar-track{background:transparent;}
::-webkit-scrollbar-thumb{background:rgba(100,220,200,0.25);border-radius:4px;}

@keyframes ripple{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.4);opacity:0}}
@keyframes orbit1{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes orbit2{from{transform:rotate(0deg)}to{transform:rotate(-360deg)}}
@keyframes pulse{0%,100%{opacity:.4;transform:scale(1)}50%{opacity:1;transform:scale(1.3)}}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@keyframes typing{0%,60%,100%{transform:translateY(0);opacity:.4}30%{transform:translateY(-5px);opacity:1}}

.orbit1{animation:orbit1 12s linear infinite!important;}
.orbit2{animation:orbit2 18s linear infinite!important;}
.dot-pulse{animation:pulse 2s ease-in-out infinite;}
.dot-pulse2{animation:pulse 2s ease-in-out infinite .6s;}
.dot-pulse3{animation:pulse 2s ease-in-out infinite 1.2s;}
.speaking-bob{animation:bob 0.8s ease-in-out infinite;}

.typing-dot{display:inline-block;width:7px;height:7px;background:rgba(100,220,200,0.5);border-radius:50%;margin:0 3px;animation:typing 1.2s ease-in-out infinite;}
.typing-dot:nth-child(2){animation-delay:.2s;}
.typing-dot:nth-child(3){animation-delay:.4s;}

.dot-a,.dot-b,.dot-c{display:inline-block;width:5px;height:5px;background:#64dcc8;border-radius:50%;animation:typing 1s infinite;}
.dot-b{animation-delay:.2s;}
.dot-c{animation-delay:.4s;}

button:focus{outline:none;}
input:focus{outline:none;}
`;
