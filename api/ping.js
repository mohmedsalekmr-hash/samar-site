// يُستدعى مرة يومياً من مُجدول Vercel (انظر vercel.json)
// يقرأ صفاً واحداً من قاعدة سوبر بيز حتى لا يُوقَف المشروع المجاني بسبب قلة النشاط.
const SUPABASE_URL = "https://tpmxnxtyhhsrgoyoajyk.supabase.co";
const SUPABASE_KEY = "sb_publishable_VSGiA5iz1YCKkkUBDlEUqg_yhnJV68h"; // مفتاح عام

module.exports = async (req, res) => {
  try {
    const r = await fetch(SUPABASE_URL + "/rest/v1/heartbeat?select=id&limit=1", {
      headers: { apikey: SUPABASE_KEY },
    });
    const ok = r.ok;
    res.status(ok ? 200 : 502).json({ ok, supabase: r.status, at: new Date().toISOString() });
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e) });
  }
};
