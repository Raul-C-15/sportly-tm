import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface VapidServiceConfig {
  public_key: string;
  private_key_jwk: JsonWebKey;
  webhook_secret: string;
  subject: string;
}

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

function getAdminSecretKey(): string {
  const rawDict = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (rawDict) {
    try {
      const parsed = JSON.parse(rawDict) as Record<string, string>;
      if (parsed.default) return parsed.default;
      const first = Object.values(parsed)[0];
      if (first) return first;
    } catch {
      // fall through
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(b64url.length / 4) * 4, "=");
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((acc, a) => acc + a.length, 0);
  const res = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    res.set(arr, offset);
    offset += arr.length;
  }
  return res;
}

async function hmacSha256(
  keyBytes: Uint8Array,
  dataBytes: Uint8Array
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, dataBytes);
  return new Uint8Array(sig);
}

async function hkdfOneBlock(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number
): Promise<Uint8Array> {
  const prk = await hmacSha256(salt, ikm);
  const okm = await hmacSha256(prk, concatBytes(info, new Uint8Array([1])));
  return okm.slice(0, length);
}

async function createVapidJwt(
  endpoint: string,
  subject: string,
  privateKeyJwk: JsonWebKey
): Promise<string> {
  const origin = new URL(endpoint).origin;
  const enc = new TextEncoder();
  const headerB64 = bytesToBase64Url(
    enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))
  );
  const payloadB64 = bytesToBase64Url(
    enc.encode(
      JSON.stringify({
        aud: origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub: subject,
      })
    )
  );
  const unsignedToken = `${headerB64}.${payloadB64}`;

  const signingKey = await crypto.subtle.importKey(
    "jwk",
    privateKeyJwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    signingKey,
    enc.encode(unsignedToken)
  );

  return `${unsignedToken}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

/**
 * RFC 8291 aes128gcm Web Push content encryption using standard WebCrypto.
 * Compatible with iOS Safari Web Push (APNs), Chrome/Android (FCM), and Mozilla Push.
 */
async function encryptWebPushAes128Gcm(
  plaintextJson: string,
  p256dhB64Url: string,
  authB64Url: string
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const uaPublicBytes = base64UrlToBytes(p256dhB64Url);
  const authSecretBytes = base64UrlToBytes(authB64Url);

  const uaPublicKey = await crypto.subtle.importKey(
    "raw",
    uaPublicBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );

  const asKeyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );

  const asPublicRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", asKeyPair.publicKey)
  );

  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: uaPublicKey },
      asKeyPair.privateKey,
      256
    )
  );

  const keyInfo = concatBytes(
    enc.encode("WebPush: info\0"),
    uaPublicBytes,
    asPublicRaw
  );
  const ikm = await hkdfOneBlock(authSecretBytes, ecdhSecret, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdfOneBlock(
    salt,
    ikm,
    enc.encode("Content-Encoding: aes128gcm\0"),
    16
  );
  const nonce = await hkdfOneBlock(
    salt,
    ikm,
    enc.encode("Content-Encoding: nonce\0"),
    12
  );

  const aesKey = await crypto.subtle.importKey(
    "raw",
    cek,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );

  const paddedPlaintext = concatBytes(
    enc.encode(plaintextJson),
    new Uint8Array([0x02])
  );

  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce, tagLength: 128 },
      aesKey,
      paddedPlaintext
    )
  );

  // 86-byte aes128gcm header: salt(16) || rs=4096(4) || idlen=65(1) || keyid(65)
  const recordSize = new Uint8Array([0x00, 0x00, 0x10, 0x00]);
  const idLen = new Uint8Array([asPublicRaw.length]);
  return concatBytes(salt, recordSize, idLen, asPublicRaw, ciphertext);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const secretKey = getAdminSecretKey();
    if (!supabaseUrl || !secretKey) {
      return new Response(
        JSON.stringify({ error: "Missing server configuration" }),
        {
          status: 500,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: cfgData, error: cfgErr } = await supabaseAdmin.rpc(
      "get_service_push_config"
    );
    if (cfgErr || !cfgData) {
      return new Response(
        JSON.stringify({ error: "Push configuration unavailable" }),
        {
          status: 500,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    const cfg = cfgData as VapidServiceConfig;
    const bodyJson = (await req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    let targetUserId = "";
    let notifTitle = "";
    let notifBody = "";
    let notifUrl = "/";
    let notifTag = "sportlytm-live";

    const webhookHeader = req.headers.get("x-webhook-secret") || "";
    if (
      webhookHeader &&
      cfg.webhook_secret &&
      timingSafeEqualStr(webhookHeader, cfg.webhook_secret)
    ) {
      // Authorized internal call from Postgres pg_net trigger
      targetUserId = String(bodyJson.user_id || "");
      notifTitle = String(bodyJson.title || "SportlyTM");
      notifBody = String(bodyJson.body || "Activitate nouă la meciul tău.");
      notifUrl = String(bodyJson.url || "/");
      notifTag = String(bodyJson.tag || "sportlytm-live");
    } else {
      // Otherwise require a valid user JWT and only allow self-test push
      const authHeader = req.headers.get("authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      if (!token) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }

      const { data: authData, error: authErr } =
        await supabaseAdmin.auth.getUser(token);
      if (authErr || !authData?.user) {
        return new Response(JSON.stringify({ error: "Invalid token" }), {
          status: 401,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }

      if (bodyJson.action !== "test") {
        return new Response(JSON.stringify({ error: "Forbidden action" }), {
          status: 403,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        });
      }

      targetUserId = authData.user.id;
      notifTitle = "Notificările SportlyTM sunt active!";
      notifBody =
        "Primești alerte instant când cineva intră la meciul tău sau scrie în chat.";
      notifUrl = "/";
      notifTag = `sportlytm-test-${Date.now()}`;
    }

    if (!targetUserId) {
      return new Response(JSON.stringify({ error: "Missing target user" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const { data: subs, error: subsErr } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .eq("user_id", targetUserId);

    if (subsErr || !subs || subs.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, delivered: 0, total: 0 }),
        {
          status: 200,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    const payloadStr = JSON.stringify({
      title: notifTitle,
      body: notifBody,
      url: notifUrl,
      tag: notifTag,
    });

    let delivered = 0;
    const staleIds: string[] = [];

    await Promise.all(
      (subs as PushSubscriptionRow[]).map(async (sub) => {
        try {
          const encryptedBody = await encryptWebPushAes128Gcm(
            payloadStr,
            sub.p256dh,
            sub.auth
          );
          const vapidJwt = await createVapidJwt(
            sub.endpoint,
            cfg.subject,
            cfg.private_key_jwk
          );

          const pushRes = await fetch(sub.endpoint, {
            method: "POST",
            headers: {
              Authorization: `vapid t=${vapidJwt}, k=${cfg.public_key}`,
              "Content-Encoding": "aes128gcm",
              "Content-Type": "application/octet-stream",
              "Content-Length": String(encryptedBody.byteLength),
              TTL: "86400",
              Urgency: "high",
            },
            body: encryptedBody,
          });

          if (pushRes.status >= 200 && pushRes.status < 300) {
            delivered += 1;
          } else if (pushRes.status === 404 || pushRes.status === 410) {
            staleIds.push(sub.id);
          }
        } catch {
          // Ignore individual endpoint network error
        }
      })
    );

    if (staleIds.length > 0) {
      await supabaseAdmin
        .from("push_subscriptions")
        .delete()
        .in("id", staleIds);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        delivered,
        total: subs.length,
        cleaned: staleIds.length,
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Internal error",
      }),
      {
        status: 500,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  }
});
