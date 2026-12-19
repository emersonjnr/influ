// REDES SOCIAIS FALSAS para os testes: imita o login (OAuth) e as APIs do Google/YouTube,
// Instagram, TikTok, Twitch, Pinterest e Threads. Porta 4020. O "login" já aprova na hora e volta para a Influ com um código.
import http from "node:http";
const PORT = Number(process.env.FAKE_SOCIAL_PORT ?? 4020);
let followers = { yt: 52300, ig: 18400, tt: 91000, tw: 4300, pi: 2100, th: 7600, fb: 12800, dc: 1500, tg: 3400, ytHidden: false };
const json = (res, data, code = 200) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"); const p = u.pathname;
  let body = ""; for await (const c of req) body += c;
  const form = Object.fromEntries(new URLSearchParams(body));
  if (p === "/__followers") { followers = { ...followers, ...JSON.parse(body || "{}") }; return json(res, followers); }
  // login: devolve para redirect_uri com code e state
  if (p.endsWith("/auth")) {
    const back = new URL(u.searchParams.get("redirect_uri")); back.searchParams.set("code", `code-${p.split("/")[1]}`); back.searchParams.set("state", u.searchParams.get("state"));
    res.writeHead(302, { Location: back.toString() }); return res.end();
  }
  if (p.endsWith("/token")) {
    if (!form.client_secret && !(req.headers.authorization ?? "").startsWith("Basic ")) return json(res, { error: "invalid_client" }, 400);
    return json(res, { access_token: `tok-${p.split("/")[1]}-${Date.now()}`, refresh_token: "ref-1", expires_in: 3600 });
  }
  if (p === "/instagram/long" || p === "/instagram/refresh") return json(res, { access_token: `long-ig-${Date.now()}`, token_type: "bearer", expires_in: 5183944 });
  if (p === "/threads/long" || p === "/threads/refresh") return json(res, { access_token: `long-th-${Date.now()}`, expires_in: 5183944 });
  if (p === "/twitch/users") return json(res, { data: [{ id: "tw-1", login: "larigames", display_name: "LariGames" }] });
  if (p === "/twitch/followers") return json(res, { total: followers.tw, data: [] });
  if (p === "/pinterest/me") return json(res, { id: "pi-1", username: "lariideias", follower_count: followers.pi, following_count: 10, pin_count: 340, monthly_views: 88000 });
  if (p === "/threads/me") return json(res, { id: "th-1", username: "larimonteiro" });
  if (p === "/threads/insights") return json(res, { data: [{ name: "followers_count", total_value: { value: followers.th } }] });
  if (p === "/youtube/channels") return json(res, { items: [{ id: "UC_fake123", snippet: { title: "Canal da Lari", customUrl: "@larimonteiro" }, statistics: followers.ytHidden ? { hiddenSubscriberCount: true, viewCount: "1200000", videoCount: "87" } : { subscriberCount: String(followers.yt), viewCount: "1200000", videoCount: "87" } }] });
  if (p === "/facebook/long") return json(res, { access_token: `long-fb-${Date.now()}`, token_type: "bearer", expires_in: 5183944 });
  if (p === "/facebook/pages") return json(res, { data: [{ id: "fb-pg-1", name: "Lari Monteiro", link: "https://facebook.com/larimonteiro", followers_count: followers.fb }, { id: "fb-pg-2", name: "Receitas da Lari", followers_count: 300 }] });
  if (p === "/discord/me") return json(res, { id: "dc-1", username: "larimonteiro" });
  if (p === "/discord/guilds") return json(res, [{ id: "g1", name: "Comunidade da Lari", owner: true, approximate_member_count: followers.dc }, { id: "g2", name: "Servidor de outro", owner: false, approximate_member_count: 99999 }]);
  // Telegram Bot API (o robô é admin do @canaldalari)
  if (p === "/telegram/getChat") return u.searchParams.get("chat_id") === "@canaldalari" ? json(res, { ok: true, result: { id: -1001, type: "channel", title: "Canal da Lari", username: "canaldalari" } }) : json(res, { ok: false, description: "Bad Request: chat not found" }, 400);
  if (p === "/telegram/getChatAdministrators") return json(res, { ok: true, result: [{ user: { username: "InfluTesteBot" } }] });
  if (p === "/telegram/getChatMemberCount") return json(res, { ok: true, result: followers.tg });
  if (p === "/instagram/me") return json(res, { user_id: "17841400000", username: "larimonteiro", followers_count: followers.ig, follows_count: 300, media_count: 240, account_type: "MEDIA_CREATOR" });
  // engajamento: 12 posts com 800 curtidas + 120 comentários → 920 / 18.400 = 5%
  if (p === "/instagram/media") return json(res, { data: Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, like_count: 800, comments_count: 120 })) });
  // público oficial (instagram_business_manage_insights): contagens por idade, gênero e cidade
  if (p === "/instagram/insights") {
    const b = u.searchParams.get("breakdown");
    const rows = { age: { "18-24": 2000, "25-34": 4500, "35-44": 2500, "45-54": 700, "55-64": 300 }, gender: { F: 7200, M: 2600, U: 200 }, city: { "São Vicente, São Paulo": 3200, "Santos, São Paulo": 2100, "Praia Grande, São Paulo": 900 } }[b] ?? {};
    return json(res, { data: [{ name: "follower_demographics", period: "lifetime", total_value: { breakdowns: [{ dimension_keys: [b], results: Object.entries(rows).map(([k, v]) => ({ dimension_values: [k], value: v })) }] } }] });
  }
  if (p === "/tiktok/me") return json(res, { data: { user: { open_id: "tt-open-1", username: "larimonteiro", display_name: "Lari", follower_count: followers.tt, following_count: 120, likes_count: 2300000, video_count: 310 } }, error: { code: "ok" } });
  json(res, { error: `rota falsa não implementada: ${p}` }, 404);
}).listen(PORT, () => console.log(`Redes falsas em http://127.0.0.1:${PORT}`));
