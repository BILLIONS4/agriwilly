// Assistant intégré : répond en français à partir des données de l'application.
// Cerveau hybride : le moteur local répond d'abord (sur l'appareil, sans connexion ni clé API) ;
// quand l'application tourne dans Claude, Claude prend le relais pour les questions que le moteur ne comprend pas
// ou pour approfondir. On peut dicter la question et écouter la réponse.
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUp, Mic, RotateCcw, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Reponse } from "@/lib/assistant";
// Le moteur (lecture des données) n'est chargé qu'à la première ouverture de l'assistant
type Moteur = typeof import("@/lib/assistant");
import { ROLES } from "@/lib/perm";
import { capacitesClaude, QUESTION_MAX, MESSAGES_DICTEE, parler, peutParler, promptClaude, reconnaissanceNavigateur, sansMarkdown, type CapClaude } from "@/lib/voix";
import { GrueAssistant, GrueSvg } from "./grue";
import "@/assistant.css";

type Message = { id: number; de: "moi" | "assistant"; texte: string; rep?: Reponse; claude?: boolean; enCours?: boolean; question?: string };

const lireVoix = () => { try { return localStorage.getItem("ppm-assistant-voix") === "1"; } catch { return false; } };

export function Assistant() {
  const { d, moi } = useStore();
  const [ouvert, setOuvert] = useState(false);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [saisie, setSaisie] = useState("");
  const [reflechit, setReflechit] = useState(false);
  const [cc, setCc] = useState<CapClaude>({ dictation: null, tts: null, sample: null });
  const [voixOn, setVoixOn] = useState(lireVoix);
  const [ecoute, setEcoute] = useState(false);
  const [partiel, setPartiel] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [parleId, setParleId] = useState<number | null>(null);
  const fil = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLTextAreaElement>(null);
  const n = useRef(0);
  const rec = useRef<{ stop: () => void } | null>(null);
  const dicte = useRef("");
  const stopParole = useRef<(() => void) | null>(null);
  const abandon = useRef<AbortController | null>(null);
  const envoyerRef = useRef<(q: string, vocal: boolean) => void>(() => {});
  const prenom = moi?.nom.split(" ")[0] ?? "";
  const [moteur, setMoteur] = useState<Moteur | null>(null);
  useEffect(() => { if (ouvert && !moteur) import("@/lib/assistant").then(setMoteur).catch(() => {}); }, [ouvert, moteur]);

  // Capacités de Claude (dans Claude seulement) et dictée locale du navigateur
  useEffect(() => {
    let vivant = true;
    capacitesClaude().then((c) => { if (vivant) setCc(c); });
    return () => { vivant = false; };
  }, []);
  // Ctrl + K ou « / » ouvre l'assistant (raccourci posé dans la coque)
  useEffect(() => { const o = () => setOuvert(true); addEventListener("ppm-assistant", o); return () => removeEventListener("ppm-assistant", o); }, []);
  // Dictée de Claude : on branche ses événements une fois
  useEffect(() => {
    const dc = cc.dictation; if (!dc) return;
    dc.onPartial?.(({ text }: { text: string }) => setPartiel(text));
    dc.onFinal?.(({ text }: { text: string }) => { dicte.current = `${dicte.current} ${text}`.trim(); setSaisie(dicte.current); setPartiel(""); });
    dc.onState?.(({ state }: { state: string }) => {
      if (state === "listening") return setEcoute(true);
      setEcoute(false); setPartiel("");
      if (dicte.current.trim()) { const q = dicte.current; dicte.current = ""; envoyerRef.current(q, true); }
    });
  }, [cc.dictation]);

  useEffect(() => {
    if (!ouvert) { stopParole.current?.(); rec.current?.stop(); return; }
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") setOuvert(false); };
    window.addEventListener("keydown", echap);
    setTimeout(() => champ.current?.focus(), 60);
    return () => window.removeEventListener("keydown", echap);
  }, [ouvert]);
  // La réponse se lit depuis son début : on remonte la question posée en haut du fil
  const nbMsgs = msgs.length;
  useEffect(() => {
    const f = fil.current; if (!f) return;
    const q = [...f.querySelectorAll<HTMLElement>(".as-moi")].pop();
    f.scrollTo({ top: q ? Math.max(0, q.offsetTop - 12) : 0, behavior: "smooth" });
  }, [nbMsgs, reflechit]);
  // Nouvelle conversation quand l'utilisateur change
  useEffect(() => { setMsgs([]); }, [moi?.id]);

  if (!moi || !d) return null;

  const ecouterReponse = (m: Message) => {
    stopParole.current?.();
    if (parleId === m.id) { setParleId(null); return; }
    setParleId(m.id);
    const paras = m.texte.split("\n").filter(Boolean);
    stopParole.current = parler(paras, cc.tts, () => setParleId((x) => (x === m.id ? null : x)));
  };

  const demanderClaude = (question: string, vocal: boolean, historique: Message[], secours?: Reponse) => {
    const id = ++n.current;
    setMsgs((l) => [...l, { id, de: "assistant", texte: "", claude: true, enCours: true }]);
    abandon.current?.abort();
    const ac = new AbortController(); abandon.current = ac;
    const maj = (t: string, fin = false) => setMsgs((l) => l.map((m) => (m.id === id ? { ...m, texte: t, enCours: !fin } : m)));
    let contexte = "";
    try { contexte = moteur ? moteur.contexteDonnees(d, moi) : ""; } catch { contexte = ""; }
    const hist = historique.filter((m) => m.texte).map((m) => ({ de: m.de, texte: m.texte }));
    Promise.resolve()
      .then(() => cc.sample(promptClaude(contexte, hist, question), { cache: false, signal: ac.signal, onText: ({ text }: { text: string }) => maj(sansMarkdown(text)) }))
      .then((r: { text: string }) => {
        const t = sansMarkdown(r.text).trim() || "Claude n'a pas renvoyé de réponse.";
        maj(t, true);
        if (voixOn || vocal) { setParleId(id); stopParole.current = parler(t.split("\n").filter(Boolean), cc.tts, () => setParleId((x) => (x === id ? null : x))); }
      })
      .catch((e: { code?: string }) => {
        if (ac.signal.aborted) return;
        if (e?.code === "not_granted") setCc((c) => ({ ...c, sample: null }));
        const motif = e?.code === "rate_limited" ? "Claude est très sollicité en ce moment : réessayez dans un instant." : e?.code === "not_granted" ? "Claude n'a pas été autorisé pour cette application." : "Claude n'a pas pu répondre (connexion ?).";
        setMsgs((l) => l.map((m) => (m.id === id ? { ...m, texte: `${motif} ${secours?.texte ?? ""}`.trim(), claude: false, enCours: false, rep: secours ? { ...secours, texte: `${motif}\n${secours.texte}` } : undefined } : m)));
      });
  };

  const poser = (q: string, vocal = false) => {
    const t = q.trim().slice(0, QUESTION_MAX);
    if (!t || reflechit || !moteur) return;
    stopParole.current?.();
    setInfo(null);
    const historique = msgs;
    setMsgs((l) => [...l, { id: ++n.current, de: "moi", texte: t }]);
    setSaisie(""); dicte.current = "";
    let rep: Reponse;
    try { rep = moteur.repondre(d, moi, t); } catch { rep = { compris: false, texte: "Je n'ai pas pu lire les données pour cette question. Reformulez-la ou ouvrez l'écran concerné." }; }
    if (rep.compris === false && cc.sample) { demanderClaude(t, vocal, historique, rep); return; }
    setReflechit(true);
    window.setTimeout(() => {
      const id = ++n.current;
      setMsgs((l) => [...l, { id, de: "assistant", texte: rep.texte, rep, question: t }]);
      setReflechit(false);
      if (voixOn || vocal) { setParleId(id); stopParole.current = parler(rep.texte.split("\n").filter(Boolean), cc.tts, () => setParleId((x) => (x === id ? null : x))); }
    }, 280);
  };
  envoyerRef.current = poser;

  const approfondir = (m: Message) => {
    const q = `Approfondis : ${m.question}`;
    const historique = msgs;
    setMsgs((l) => [...l, { id: ++n.current, de: "moi", texte: q }]);
    demanderClaude(`${m.question} Approfondis l'analyse : causes, mécanisme, et ce qu'il faut décider.`, false, historique);
  };

  // ── Dictée : Claude d'abord (dans Claude), sinon le navigateur
  const SR = reconnaissanceNavigateur();
  const dicteePossible = !!cc.dictation || !!SR;
  const basculerDictee = () => {
    setInfo(null);
    stopParole.current?.();
    if (ecoute) {
      if (cc.dictation) { cc.dictation.stop().catch(() => {}); } else rec.current?.stop();
      return;
    }
    dicte.current = saisie.trim();
    if (cc.dictation) {
      cc.dictation.start().catch((e: { code?: string }) => { setEcoute(false); setInfo(MESSAGES_DICTEE[e?.code ?? ""] ?? "La dictée n'a pas pu démarrer. Tapez la question."); });
      setEcoute(true);
      return;
    }
    if (!SR) return;
    const r = new SR();
    r.lang = "fr-FR"; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    // Sans Internet, on demande la reconnaissance sur l'appareil (Chrome récent, français installé) ;
    // sinon le navigateur répond « language-not-supported » ou « network » et on l'explique
    if (!navigator.onLine) { if ("processLocally" in r) r.processLocally = true; else { setInfo(MESSAGES_DICTEE.network); return; } }
    r.onresult = (e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => {
      let fin = "", provisoire = "";
      for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) fin += x[0].transcript; else provisoire += x[0].transcript; }
      if (fin) { dicte.current = `${dicte.current} ${fin}`.trim(); setSaisie(dicte.current); }
      setPartiel(provisoire);
    };
    r.onerror = (e: { error: string }) => { if (e.error !== "aborted") setInfo(MESSAGES_DICTEE[e.error] ?? "La dictée s'est interrompue. Tapez la question."); };
    r.onend = () => {
      setEcoute(false); setPartiel(""); rec.current = null;
      if (dicte.current.trim()) { const q = dicte.current; dicte.current = ""; envoyerRef.current(q, true); }
    };
    try { r.start(); rec.current = r; setEcoute(true); } catch { setInfo("La dictée n'a pas pu démarrer. Tapez la question."); }
  };

  const basculerVoix = () => {
    const v = !voixOn; setVoixOn(v);
    try { localStorage.setItem("ppm-assistant-voix", v ? "1" : "0"); } catch { /* rien */ }
    if (!v) stopParole.current?.();
  };
  const voixPossible = !!cc.tts || peutParler();
  const props = moteur ? moteur.suggestions(d, moi) : [];

  return (
    <>
      {!ouvert && (
        <button type="button" className="as-fab no-print" onClick={() => setOuvert(true)} aria-label="Ouvrir l'assistant" title="Poser une question sur vos données (Ctrl + K)">
          <GrueAssistant taille={40} className="as-fab-grue" /><span className="as-fab-txt">Assistant</span>
        </button>
      )}
      {ouvert && <div className="as-voile no-print" onClick={() => setOuvert(false)} />}
      {ouvert && (
        <section className="as-panneau no-print" role="dialog" aria-label="Assistant">
          <header className="as-tete">
            <span className="as-logo"><GrueSvg size={26} /></span>
            <div className="min-w-0 flex-1">
              <p className="as-titre">Assistant</p>
              <p className="as-sous">{cc.sample ? "Moteur local + Claude en ligne" : "Lit vos données et vous les explique"} · {ROLES[moi.role]}</p>
            </div>
            {voixPossible && <button type="button" className={`as-btn ${voixOn ? "as-btn-actif" : ""}`} onClick={basculerVoix} title={voixOn ? "Ne plus lire les réponses" : "Lire les réponses à voix haute"} aria-label={voixOn ? "Ne plus lire les réponses à voix haute" : "Lire les réponses à voix haute"} aria-pressed={voixOn}>{voixOn ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>}
            {msgs.length > 0 && <button type="button" className="as-btn" onClick={() => { stopParole.current?.(); abandon.current?.abort(); setMsgs([]); }} title="Nouvelle conversation" aria-label="Nouvelle conversation"><RotateCcw size={17} /></button>}
            <button type="button" className="as-btn" onClick={() => setOuvert(false)} title="Fermer" aria-label="Fermer l'assistant"><X size={19} /></button>
          </header>
          <div className="as-fil" ref={fil}>
            {!msgs.length && (
              <div className="as-accueil">
                <div className="as-grue-heros"><GrueAssistant taille={132} traits vitesse={reflechit ? 2.5 : 1} /></div>
                <p className="as-bonjour">Bonjour {prenom}.</p>
                <p>Je lis votre tableau de bord : marges, coûts de revient, seuils de rentabilité, écarts, trésorerie, stocks et alertes. {dicteePossible ? "Parlez ou tapez votre question" : "Posez une question avec vos mots"}, ou choisissez-en une.</p>
                {moteur ? <div className="as-chips as-chips-col">{props.map((s) => <button key={s} type="button" onClick={() => poser(s)}>{s}</button>)}</div> : <div className="as-attente" aria-label="Chargement"><span /><span /><span /></div>}
                <p className="as-note">{cc.sample
                  ? "Les réponses sont d'abord calculées sur l'appareil. Quand une question dépasse le moteur local, ou si vous demandez d'approfondir, Claude répond en ligne à partir des seules données que votre rôle autorise."
                  : "Les réponses sont calculées sur l'appareil à partir des données de l'application, même sans connexion. Rien n'est envoyé à l'extérieur, et chacun ne voit que ce que son rôle autorise."}</p>
              </div>
            )}
            {msgs.map((m) => m.de === "moi"
              ? <div key={m.id} className="as-moi"><p>{m.texte}</p></div>
              : (
                <div key={m.id} className={`as-rep ${m.claude ? "as-rep-claude" : ""}`}>
                  {m.claude && <span className="as-source"><Sparkles size={13} />Claude · en ligne</span>}
                  {m.enCours && !m.texte && <span className="as-attente"><span /><span /><span /></span>}
                  {m.texte.split("\n").filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}
                  {!m.claude && !!m.rep?.lignes?.length && (
                    <ul className="as-lignes">
                      {m.rep.lignes.map((l, i) => <li key={i} className={l.ton ? `as-${l.ton}` : ""}><span className="as-lib">{l.libelle}</span><span className="as-val tabular">{l.valeur}</span></li>)}
                    </ul>
                  )}
                  {!m.claude && !!m.rep?.liens?.length && (
                    <div className="as-liens">
                      {m.rep.liens.map((l) => <a key={l.href} href={l.href} onClick={() => { if (window.matchMedia("(max-width: 767px)").matches) setOuvert(false); }}>{l.libelle}<ArrowRight size={14} /></a>)}
                    </div>
                  )}
                  {!m.enCours && !!m.texte && (
                    <div className="as-actions">
                      {voixPossible && <button type="button" onClick={() => ecouterReponse(m)}>{parleId === m.id ? <><Square size={13} />Arrêter</> : <><Volume2 size={14} />Écouter</>}</button>}
                      {cc.sample && !m.claude && m.question && m.rep?.compris !== false && <button type="button" onClick={() => approfondir(m)}><Sparkles size={14} />Approfondir avec Claude</button>}
                    </div>
                  )}
                  {!m.claude && !!m.rep?.suggestions?.length && (
                    <div className="as-chips">{m.rep.suggestions.slice(0, 4).map((s) => <button key={s} type="button" onClick={() => poser(s)}>{s}</button>)}</div>
                  )}
                </div>
              ))}
            {reflechit && <div className="as-rep as-attente" aria-label="L'assistant prépare sa réponse"><span /><span /><span /></div>}
          </div>
          {(ecoute || info) && (
            <p className={`as-etat ${ecoute ? "as-etat-ecoute" : ""}`} aria-live="polite">
              {ecoute ? <><span className="as-onde" aria-hidden="true"><i /><i /><i /><i /></span>{partiel || (saisie ? saisie : "Je vous écoute… parlez, puis faites une pause.")}</> : info}
            </p>
          )}
          <form className="as-saisie" onSubmit={(e) => { e.preventDefault(); poser(saisie); }}>
            {dicteePossible && (
              <button type="button" className={`as-micro ${ecoute ? "as-micro-on" : ""}`} onClick={basculerDictee} aria-label={ecoute ? "Arrêter la dictée et envoyer" : "Dicter la question"} title={ecoute ? "Arrêter et envoyer" : "Dicter la question"}>
                {ecoute ? <Square size={16} /> : <Mic size={19} />}
              </button>
            )}
            <textarea ref={champ} rows={1} maxLength={QUESTION_MAX} value={saisie} placeholder={dicteePossible ? "Votre question, ou touchez le micro…" : "Votre question…"} aria-label="Votre question"
              onChange={(e) => { setSaisie(e.target.value); dicte.current = e.target.value; }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); poser(saisie); } }} />
            <button type="submit" className="as-envoyer" disabled={!saisie.trim() || reflechit} aria-label="Envoyer"><ArrowUp size={18} /></button>
          </form>
        </section>
      )}
    </>
  );
}
