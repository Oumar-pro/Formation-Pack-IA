// API de conversion Meta. Le jeton reste côté serveur, dans la variable META_CONVERSIONS_TOKEN de Vercel.
const PIXEL_ID = process.env.META_PIXEL_ID || "1003678265702531";
const VERSION = "v26.0";
const EVENEMENTS = new Set(["PageView", "ViewContent", "InitiateCheckout"]);
const PRODUIT = { content_name: "Motion Design Pro avec l'IA", content_type: "product", currency: "XOF", value: 6750 };
const texte = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }

  const hote = req.headers["x-forwarded-host"] || req.headers.host || "";
  const origine = req.headers.origin;
  if (origine) {
    let ok = false;
    try { ok = new URL(origine).host === hote; } catch (e) { ok = false; }
    if (!ok) return res.status(403).end();
  }

  let corps = req.body;
  if (typeof corps === "string") { try { corps = JSON.parse(corps); } catch (e) { return res.status(400).end(); } }
  corps = corps || {};

  const nom = corps.event_name;
  const id = texte(corps.event_id, 100);
  const url = texte(corps.url, 2000);
  if (!EVENEMENTS.has(nom) || !/^[\w.-]+$/.test(id) || !url) return res.status(400).end();
  try { if (new URL(url).host !== hote) return res.status(400).end(); } catch (e) { return res.status(400).end(); }

  const jeton = process.env.META_CONVERSIONS_TOKEN;
  if (!jeton) { console.warn("META_CONVERSIONS_TOKEN manquant"); return res.status(204).end(); }

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const user_data = { client_user_agent: texte(req.headers["user-agent"], 500) };
  if (ip) user_data.client_ip_address = ip;
  const fbp = texte(corps.fbp, 300), fbc = texte(corps.fbc, 600);
  if (/^fb\.\d\.\d+\.\S+$/.test(fbp)) user_data.fbp = fbp;
  if (/^fb\.\d\.\d+\.\S+$/.test(fbc)) user_data.fbc = fbc;

  const evenement = { event_name: nom, event_time: Math.floor(Date.now() / 1000), event_id: id, action_source: "website", event_source_url: url, user_data };
  if (nom !== "PageView") evenement.custom_data = PRODUIT;
  const envoi = { data: [evenement], access_token: jeton };
  if (process.env.META_TEST_EVENT_CODE) envoi.test_event_code = process.env.META_TEST_EVENT_CODE;

  try {
    const r = await fetch(`https://graph.facebook.com/${VERSION}/${PIXEL_ID}/events`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(envoi), signal: AbortSignal.timeout(5000)
    });
    if (!r.ok) console.error("Meta a refusé l'événement", r.status);
  } catch (e) { console.error("Envoi vers Meta impossible", e.name); }
  return res.status(204).end();
};
