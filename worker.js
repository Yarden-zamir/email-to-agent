import { EmailMessage } from "cloudflare:email";
import PostalMime from "postal-mime";

export default {
  // Mail to your address arrives here. Hand it to the agent as JSON.
  async email(message, env) {
    const mail = await PostalMime.parse(message.raw);
    const about = { from: message.from, to: message.to, subject: (mail.subject ?? "").slice(0, 200) };
    const data = b64(JSON.stringify(about));
    const res = await fetch(env.HOOK_URL, {
      method: "POST",
      redirect: "manual", // A login page is a failure, not a delivery.
      headers: {
        "content-type": "application/json",
        // Only for a T3 Code behind Cloudflare Access.
        ...(env.ACCESS_ID && { "cf-access-client-id": env.ACCESS_ID, "cf-access-client-secret": env.ACCESS_SECRET }),
      },
      body: JSON.stringify({
        id: mail.messageId ?? crypto.randomUUID(),
        ...about,
        text: (mail.text || mail.html || "").slice(0, 20000),
        notify: `${env.URL}/notify?d=${data}&s=${await sign(env, data)}`,
      }),
    });
    if (!res.ok) message.setReject(`The agent did not take the email (${res.status})`);
  },

  // The agent calls the signed notify link. Only that link can make the Worker send you mail.
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "POST" || url.pathname !== "/notify") return new Response("Not found", { status: 404 });
    const data = url.searchParams.get("d") ?? "";
    if (!(await verify(env, data, url.searchParams.get("s") ?? ""))) return new Response("Bad link", { status: 403 });
    const { from, to, subject } = JSON.parse(unb64(data));
    const raw = [
      `From: ${to}`,
      `To: ${env.TO}`,
      "Subject: Tomato!",
      `Message-ID: <${crypto.randomUUID()}@${to.split("@")[1]}>`,
      `Date: ${new Date().toUTCString()}`,
      "Auto-Submitted: auto-generated",
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      `An email to ${to} mentions tomato.`,
      `From: ${from}`,
      `Subject: ${subject}`,
    ].join("\r\n");
    await env.MAIL.send(new EmailMessage(to, env.TO, raw));
    return new Response("Sent");
  },
};

const enc = new TextEncoder();
const key = (env) => crypto.subtle.importKey("raw", enc.encode(env.KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
const sign = async (env, data) => b64(await crypto.subtle.sign("HMAC", await key(env), enc.encode(data)));
const verify = async (env, data, sig) => {
  try {
    return await crypto.subtle.verify("HMAC", await key(env), bytes(sig), enc.encode(data));
  } catch {
    return false;
  }
};
// base64url of text or bytes, and back.
const b64 = (v) => btoa(String.fromCharCode(...new Uint8Array(typeof v === "string" ? enc.encode(v) : v))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const unb64 = (s) => new TextDecoder().decode(bytes(s));
