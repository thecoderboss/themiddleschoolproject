const SUPABASE_URL = "https://" + ["hzcnqfzyehoctkviyfwf", "supabase", "co"].join(".");
const SUPABASE_KEY = "sb_publishable_mEl59NFDbz1V7YS_kO_OTw_4PnkhrNT";

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const cookies = parseCookies(request.headers.get("Cookie") || "");
  let token = cookies.sb_token || "";
  let userEmail = cookies.sb_user_email || "";
  let userRole = cookies.sb_user_role || "user";
  let room = url.searchParams.get("room") || "global";
  let roomPass = url.searchParams.get("pass") || "";
  let errorMsg = "";
  let infoMsg = "";

  // Check school hours lock (Mon-Fri 9:05 AM - 3:20 PM America/Toronto)
  const torontoNow = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Toronto" }));
  const day = torontoNow.getDay();
  const mins = torontoNow.getHours() * 60 + torontoNow.getMinutes();
  if (day !== 0 && day !== 6 && mins >= 545 && mins < 920) {
    return htmlResponse("<html><body><h1 style='text-align:center;margin-top:80px;'>Chat is locked until 3:20 PM!</h1></body></html>");
  }

  // Handle POST actions (Login, Signup, Logout, Send Message, Delete)
  if (request.method === "POST") {
    const form = await request.formData();
    const action = form.get("action");

    if (action === "login" || action === "signup") {
      const email = (form.get("email") || "").trim().toLowerCase();
      const password = (form.get("password") || "").trim();

      if (!email.endsWith("@chat.com")) {
        errorMsg = "Email must end with @chat.com";
      } else {
        const endpoint = action === "signup" ? "/auth/v1/signup" : "/auth/v1/token?grant_type=password";
        const authRes = await fetch(SUPABASE_URL + endpoint, {
          method: "POST",
          headers: { "apikey": SUPABASE_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });
        const authData = await authRes.json();

        if (!authRes.ok) {
          errorMsg = authData.error_description || authData.msg || "Login failed";
        } else if (action === "signup") {
          infoMsg = "Account created! Please wait for Admin approval, then log in.";
        } else {
          // Verify approval & ban status
          const roleRes = await fetch(
            `${SUPABASE_URL}/rest/v1/user_roles?email=eq.${encodeURIComponent(email)}&select=role,is_banned,is_approved`,
            { headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${authData.access_token}` } }
          );
          const roleData = await roleRes.json();
          if (!roleData || roleData.length === 0 || roleData[0].is_approved !== true) {
            errorMsg = "Pending Approval: An Admin or Owner must approve your account first.";
          } else if (roleData[0].is_banned === true) {
            errorMsg = "Access Denied: You have been banned.";
          } else {
            const headers = new Headers({ "Location": "/chat-lite" });
            headers.append("Set-Cookie", `sb_token=${authData.access_token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`);
            headers.append("Set-Cookie", `sb_user_email=${encodeURIComponent(email)}; Path=/; Secure; SameSite=Lax; Max-Age=86400`);
            headers.append("Set-Cookie", `sb_user_role=${roleData[0].role || "user"}; Path=/; Secure; SameSite=Lax; Max-Age=86400`);
            return new Response(null, { status: 303, headers });
          }
        }
      }
    } else if (action === "logout") {
      const headers = new Headers({ "Location": "/chat-lite" });
      headers.append("Set-Cookie", "sb_token=; Path=/; Max-Age=0");
      headers.append("Set-Cookie", "sb_user_email=; Path=/; Max-Age=0");
      headers.append("Set-Cookie", "sb_user_role=; Path=/; Max-Age=0");
      return new Response(null, { status: 303, headers });
    } else if (action === "send" && token && userEmail) {
      const message = (form.get("message") || "").trim();
      room = (form.get("room") || "global").trim() || "global";
      roomPass = (form.get("pass") || "").trim();
      const username = userEmail.split("@")[0];

      if (message) {
        await fetch(`${SUPABASE_URL}/rest/v1/online_chat`, {
          method: "POST",
          headers: {
            "apikey": SUPABASE_KEY,
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            name: username,
            message: message.slice(0, 200),
            role: userRole,
            room_id: room,
            room_password: room === "global" ? "" : roomPass
          })
        });
      }
      const nextUrl = room === "global"
        ? "/chat-lite"
        : `/chat-lite?room=${encodeURIComponent(room)}&pass=${encodeURIComponent(roomPass)}`;
      return Response.redirect(new URL(nextUrl, request.url), 303);
    } else if (action === "delete" && token && (userRole === "admin" || userRole === "owner")) {
      const msgId = form.get("msg_id");
      room = form.get("room") || "global";
      roomPass = form.get("pass") || "";
      if (msgId) {
        await fetch(`${SUPABASE_URL}/rest/v1/online_chat?id=eq.${encodeURIComponent(msgId)}`, {
          method: "DELETE",
          headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${token}` }
        });
      }
      const nextUrl = room === "global"
        ? "/chat-lite"
        : `/chat-lite?room=${encodeURIComponent(room)}&pass=${encodeURIComponent(roomPass)}`;
      return Response.redirect(new URL(nextUrl, request.url), 303);
        } else if (action === "approve" && token && (userRole === "admin" || userRole === "owner")) {
      const targetEmail = (form.get("target_email") || "").trim().toLowerCase();
      if (targetEmail) {
        await fetch(`${SUPABASE_URL}/rest/v1/user_roles?email=eq.${encodeURIComponent(targetEmail)}`, {
          method: "PATCH",
          headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ is_approved: true })
        });
      }
      return Response.redirect(new URL("/chat-lite", request.url), 303);
    } else if (action === "ban" && token && (userRole === "admin" || userRole === "owner")) {
      const targetEmail = (form.get("target_email") || "").trim().toLowerCase();
      if (targetEmail) {
        await fetch(`${SUPABASE_URL}/rest/v1/user_roles?email=eq.${encodeURIComponent(targetEmail)}`, {
          method: "PATCH",
          headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ is_banned: true })
        });
      }
      return Response.redirect(new URL("/chat-lite", request.url), 303);
        } else if (action === "promote" && token && userRole === "owner") {
      const targetEmail = (form.get("target_email") || "").trim().toLowerCase();
      if (targetEmail) {
        await fetch(`${SUPABASE_URL}/rest/v1/user_roles?email=eq.${encodeURIComponent(targetEmail)}`, {
          method: "PATCH",
          headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ role: "admin" })
        });
      }
      return Response.redirect(new URL("/chat-lite", request.url), 303);
    }


  }
  // Render Login Page if not logged in
  if (!token || !userEmail) {
    return htmlResponse(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Kobo Lite Chat - Login</title>
  <style>
    body { font-family: monospace; font-size: 16px; margin: 4%; background: #fff; color: #000; }
    .box { border: 2px solid #000; padding: 15px; max-width: 480px; margin: 0 auto; }
    input, button { font-family: monospace; font-size: 16px; padding: 10px; margin: 6px 0; width: 100%; box-sizing: border-box; border: 2px solid #000; }
    button { background: #000; color: #fff; font-weight: bold; }
    .err { border: 2px solid #000; background: #eee; padding: 8px; margin-bottom: 10px; font-weight: bold; }
  </style>
</head>
<body>
  <div class="box">
    <h2>KOBO LITE CHAT</h2>
    <p>End your email with <b>@chat.com</b>.</p>
    ${errorMsg ? `<div class="err">${escapeHtml(errorMsg)}</div>` : ""}
    ${infoMsg ? `<div class="err">${escapeHtml(infoMsg)}</div>` : ""}
    <form method="POST" action="/chat-lite">
      <label>Email:</label>
      <input type="text" name="email" placeholder="you@chat.com" required>
      <label>Password:</label>
      <input type="password" name="password" placeholder="******" required>
      <button type="submit" name="action" value="login">Log In</button>
      <button type="submit" name="action" value="signup" style="background:#fff;color:#000;">Sign Up</button>
    </form>
    <p><a href="/">Back to Homepage</a></p>
  </div>
</body>
</html>`);
  }

  // Fetch recent messages for logged-in user
  let queryUrl = room === "global"
  ? `${SUPABASE_URL}/rest/v1/online_chat?or=(room_id.eq.global,room_id.is.null)`
  : `${SUPABASE_URL}/rest/v1/online_chat?room_id=eq.${encodeURIComponent(room)}&room_password=eq.${encodeURIComponent(roomPass)}`;

  const msgRes = await fetch(`${queryUrl}&select=*&order=created_at.desc&limit=25`, {
    headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${token}` }
  });
  if (msgRes.status === 401) {
    const headers = new Headers({ "Location": "/chat-lite" });
    headers.append("Set-Cookie", "sb_token=; Path=/; Max-Age=0");
    return new Response(null, { status: 303, headers });
  }

  const messages = await msgRes.json();

  let feedHtml = `<p><i>The board is empty. (HTTP ${msgRes.status})</i></p>`;
  if (Array.isArray(messages) && messages.length > 0) {
    feedHtml = messages.reverse().map(m => {
      if (m.role === "system") {
        return `<div class="system-msg">${escapeHtml(m.message)}</div>`;
      }
      let bubbleCls = "msg-bubble";
      let badgeHtml = "";
      let displayName = m.name || "User";
      let displayMsg = m.message || "";

      if (displayMsg.startsWith("[BOT:")) {
        const endIdx = displayMsg.indexOf("]");
        if (endIdx > 5) {
          displayName = displayMsg.slice(5, endIdx);
          displayMsg = displayMsg.slice(endIdx + 1).trim();
          badgeHtml = `<span class="badge-ai">[AI]</span>`;
        }
      } else if (m.role === "owner") {
        bubbleCls += " msg-owner";
        badgeHtml = `<span class="glow-owner">[OWNER]</span>`;
      } else if (m.role === "admin") {
        bubbleCls += " msg-admin";
        badgeHtml = `<span class="glow-admin">[ADMIN]</span>`;
      }

      const timeStr = m.created_at
        ? new Date(m.created_at).toLocaleTimeString("en-US", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit" })
        : "";
      const delBtn = (userRole === "admin" || userRole === "owner")
        ? `<form method="POST" action="/chat-lite" style="display:inline;">
             <input type="hidden" name="action" value="delete">
             <input type="hidden" name="msg_id" value="${m.id}">
             <input type="hidden" name="room" value="${escapeHtml(room)}">
             <input type="hidden" name="pass" value="${escapeHtml(roomPass)}">
             <button type="submit" class="btn-delete" style="background:none;border:none;">[Delete]</button>
           </form>`
        : "";
      return `<div class="${bubbleCls}">
        <span class="msg-time">${timeStr}</span>
        <span class="msg-user">${escapeHtml(displayName)}</span>${badgeHtml}: ${escapeHtml(displayMsg)} ${delBtn}
      </div>`;
    }).join("");
  }

  const refreshHref = room === "global"
    ? "/chat-lite"
    : `/chat-lite?room=${encodeURIComponent(room)}&pass=${encodeURIComponent(roomPass)}`;
    let adminPanelHtml = "";
  if (userRole === "admin" || userRole === "owner") {
    const pendRes = await fetch(`${SUPABASE_URL}/rest/v1/user_roles?is_approved=eq.false&select=email`, {
      headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${token}` }
    });
    const pendList = await pendRes.json();
    const pendHtml = (Array.isArray(pendList) && pendList.length > 0)
      ? pendList.map(u => `<form method="POST" action="/chat-lite" style="margin:4px 0;">
          <input type="hidden" name="action" value="approve">
          <input type="hidden" name="target_email" value="${escapeHtml(u.email)}">
          <span>${escapeHtml(u.email)}</span> <button type="submit" class="btn-secondary" style="padding:2px 6px;">Approve</button>
        </form>`).join("")
      : "<i>None pending.</i>";

        const ownerPromoteHtml = userRole === "owner"
      ? `<form method="POST" action="/chat-lite" style="margin-top:8px; border-bottom:1px dashed #000; padding-bottom:8px;">
           <input type="hidden" name="action" value="promote">
           <b>Promote User to Admin:</b>
           <input type="text" name="target_email" class="field-box" style="padding:6px;font-size:13px;" placeholder="user@chat.com" required>
           <button type="submit" class="btn-secondary" style="margin-top:4px;">Grant Admin</button>
         </form>`
      : "";


    adminPanelHtml = `<div style="border:2px dashed #000; padding:8px; background:#f5f5f5; text-align:left; margin-bottom:12px; font-size:13px;">
      <strong>ADMIN / OWNER CONTROLS</strong>
      ${ownerPromoteHtml}
      <div style="margin-top:6px;"><b>Pending Approvals:</b> ${pendHtml}</div>
      <form method="POST" action="/chat-lite" style="margin-top:8px;">
        <input type="hidden" name="action" value="ban">
        <input type="text" name="target_email" class="field-box" style="padding:6px;font-size:13px;" placeholder="Ban email (user@chat.com)" required>
        <button type="submit" class="btn-logout" style="margin-top:4px;">Issue Ban</button>
      </form>
    </div>`;

  }

  return htmlResponse(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Live Chat (Kobo Lite)</title>
  <style>
    body { font-family: monospace, Courier, serif; background-color: #fff; color: #000; margin: 4%; font-size: 16px; line-height: 1.4; }
    .board-container { max-width: 500px; margin: 0 auto; text-align: center; }
    .board-title { font-weight: bold; font-size: 16px; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 15px; text-transform: uppercase; }
    .user-status-bar { font-size: 12px; border: 2px dashed #000; padding: 8px; margin-bottom: 15px; text-align: left; }
    .btn-logout { background: #000; color: #fff; border: 1px solid #000; padding: 6px 10px; font-family: monospace; font-size: 12px; cursor: pointer; }
    .message-feed { border: 2px solid #000; height: 280px; overflow-y: scroll; text-align: left; padding: 8px; background: #fff; margin-bottom: 15px; }
    .msg-bubble { border-bottom: 1px dashed #000; padding: 6px 4px; margin-bottom: 4px; font-size: 14px; background: #fff; }
    .msg-user { font-weight: bold; text-decoration: underline; }
    .msg-time { font-size: 11px; color: #555; float: right; }
    .msg-owner { background-color: #e6e6e6; border-left: 4px solid #000; }
    .glow-owner { font-weight: bold; background: #000; color: #fff; padding: 1px 4px; font-size: 11px; margin-left: 4px; }
    .msg-admin { border-left: 4px solid #555; background: #f4f4f4; }
    .glow-admin { font-weight: bold; border: 1px solid #000; padding: 0 3px; font-size: 11px; margin-left: 4px; }
    .badge-ai { background: #000; color: #fff; font-weight: bold; font-size: 11px; padding: 1px 4px; margin-left: 4px; }
    .system-msg { text-align: center; font-style: italic; color: #333; font-size: 13px; margin: 6px 0; padding: 5px; background: #f0f0f0; border: 1px dashed #000; }
    .btn-delete { color: #000; cursor: pointer; font-weight: bold; margin-left: 8px; text-decoration: underline; font-size: 12px; }
    .input-row { margin-bottom: 10px; text-align: left; }
    .field-box { width: 100%; box-sizing: border-box; padding: 10px; border: 2px solid #000; font-family: monospace; font-size: 15px; background: #fff; color: #000; }
    .btn-submit { display: block; width: 100%; text-align: center; padding: 12px 0; background-color: #000; color: #fff; font-weight: bold; font-size: 15px; border: 2px solid #000; cursor: pointer; margin-top: 6px; }
    .btn-secondary { display: inline-block; padding: 6px 10px; background: #fff; color: #000; border: 2px solid #000; font-family: monospace; font-weight: bold; font-size: 12px; cursor: pointer; text-decoration: none; }
    .btn-back { display: inline-block; margin-top: 16px; padding: 10px 16px; background: #fff; border: 2px solid #000; font-weight: bold; text-decoration: none; color: #000; font-size: 14px; }
  </style>
</head>
<body>
  <div class="board-container">
    <div class="board-title">KOBO LITE CHAT (${escapeHtml(room)})</div>
    <div class="user-status-bar">
      <div style="margin-bottom: 6px;">Logged in as: <strong>${escapeHtml(userEmail)}</strong> (${escapeHtml(userRole)})</div>
      <form method="POST" action="/chat-lite" style="display:inline;">
        <input type="hidden" name="action" value="logout">
        <button type="submit" class="btn-logout">Log out</button>
      </form>
      <a href="${refreshHref}" class="btn-secondary" style="margin-left:4px;">Refresh Chat</a>
      <a href="/reader-lite.html" class="btn-secondary" style="margin-left:4px;">Reader</a>
    </div>

    ${adminPanelHtml}

        <!-- MASTER ARCADE DRAWER TOGGLE (KOBO E-INK EDITION) -->
    <div style="margin-top: 12px; margin-bottom: 10px;">
      <button type="button" class="btn-submit" onclick="toggleKoboBox('kobo-arcade-drawer')">[ARCADE] OPEN / CLOSE ARCADE (3 GAMES)</button>
    </div>

    <div id="kobo-arcade-drawer" style="display:none; border:2px dashed #000; padding:10px; margin-bottom:15px; background:#f4f4f4; text-align:left;">

      <!-- GAME 1: CYBER-HATCH -->
      <div style="margin-bottom:8px;">
        <button type="button" class="btn-submit" style="padding:8px 0; font-size:13px;" onclick="toggleKoboBox('cab-pet')">Play / Hide CYBER-HATCH (Glitch Pet)</button>
      </div>
      <div id="cab-pet" style="display:none; border:2px solid #000; background:#fff; padding:8px; margin-bottom:10px;">
        <div id="pet-select">
          <strong>CHOOSE GLITCH EGG:</strong><br>
          <button type="button" class="btn-secondary" style="margin:3px;" onclick="hatchPet('Byte-Fox')">Byte-Fox</button>
          <button type="button" class="btn-secondary" style="margin:3px;" onclick="hatchPet('Glitch-Cat')">Glitch-Cat</button>
          <button type="button" class="btn-secondary" style="margin:3px;" onclick="hatchPet('Shadow-Wisp')">Shadow-Wisp</button>
          <button type="button" class="btn-secondary" style="margin:3px;" onclick="hatchPet('Gold-Dragon')">Gold-Dragon</button>
        </div>
        <div id="pet-lab" style="display:none;">
          <strong id="pet-header"></strong>
          <pre id="pet-art" style="border:2px dashed #000; padding:8px; text-align:center; font-size:14px; margin:6px 0;"></pre>
          <div id="pet-stats" style="font-size:12px; border:1px solid #000; padding:5px; margin-bottom:6px;"></div>
          <div id="pet-log" style="font-size:12px; font-weight:bold; margin-bottom:6px;">Ready!</div>
          <button type="button" class="btn-secondary" onclick="petAction('feed')">Feed</button>
          <button type="button" class="btn-secondary" onclick="petAction('train')">Debug</button>
          <button type="button" class="btn-secondary" onclick="toggleKoboBox('battle-box')">Battle</button>
          <button type="button" class="btn-secondary" onclick="resetPet()">New Egg</button>
          <form method="POST" action="/chat-lite" style="display:inline;">
            <input type="hidden" name="action" value="send">
            <input type="hidden" name="room" value="${escapeHtml(room)}">
            <input type="hidden" name="pass" value="${escapeHtml(roomPass)}">
            <input type="hidden" name="message" id="pet-share-msg" value="">
            <button type="submit" class="btn-logout" style="margin-top:4px;">Post Pet to Chat</button>
          </form>
          <div id="battle-box" style="display:none; border-top:1px dashed #000; margin-top:8px; padding-top:6px;">
            <strong>ROGUE BUG! Pick move:</strong><br>
            <button type="button" class="btn-secondary" onclick="fightMove('OVERCLOCK')">OVERCLOCK</button>
            <button type="button" class="btn-secondary" onclick="fightMove('FIREWALL')">FIREWALL</button>
            <button type="button" class="btn-secondary" onclick="fightMove('GLITCH')">GLITCH</button>
          </div>
        </div>
      </div>

      <!-- GAME 2: GRID-SWEEPER -->
      <div style="margin-bottom:8px;">
        <button type="button" class="btn-submit" style="padding:8px 0; font-size:13px;" onclick="toggleKoboBox('cab-mine')">Play / Hide GRID-SWEEPER (6x6)</button>
      </div>
      <div id="cab-mine" style="display:none; border:2px solid #000; background:#fff; padding:8px; margin-bottom:10px; text-align:center;">
        <button type="button" id="btn-flag-mode" class="btn-secondary" onclick="toggleFlagMode()">Tap: REVEAL</button>
        <button type="button" class="btn-logout" onclick="initMines()">New Grid</button>
        <div id="mine-status" style="font-weight:bold; font-size:13px; margin:6px 0;">Avoid 6 Bugs!</div>
        <div id="mine-board" style="display:table; margin:0 auto; border-collapse:collapse;"></div>
      </div>

      <!-- GAME 3: CODE-BREAKER -->
      <div>
        <button type="button" class="btn-submit" style="padding:8px 0; font-size:13px;" onclick="toggleKoboBox('cab-code')">Play / Hide CODE-BREAKER (4-Digit)</button>
      </div>
      <div id="cab-code" style="display:none; border:2px solid #000; background:#fff; padding:8px; margin-top:8px; text-align:center;">
        <div style="font-size:12px;"><strong>CRACK 4-DIGIT CODE (7 Tries)</strong><br>[OK] = Right spot | [?] = Wrong spot</div>
        <div id="code-display" style="border:2px dashed #000; padding:6px; font-size:18px; font-weight:bold; margin:6px 0;">_ _ _ _</div>
        <div id="code-pad"></div>
        <div style="margin-top:6px;">
          <button type="button" class="btn-secondary" onclick="codeClear()">Clear</button>
          <button type="button" class="btn-logout" onclick="codeGuess()">Hack</button>
          <button type="button" class="btn-secondary" onclick="initCode()">Reset</button>
        </div>
        <div id="code-history" style="margin-top:6px; font-size:12px; text-align:left;"></div>
      </div>

    </div>


    <div id="chat-feed" class="message-feed">${feedHtml}</div>


    <form method="POST" action="/chat-lite" class="input-row">
      <input type="hidden" name="action" value="send">
      <input type="hidden" name="room" value="${escapeHtml(room)}">
      <input type="hidden" name="pass" value="${escapeHtml(roomPass)}">
      <input type="text" name="message" class="field-box" placeholder="Type your message..." maxlength="200" required>
      <button type="submit" class="btn-submit">Send Message</button>
    </form>

    <div class="input-row" style="background:#f0f0f0; padding:10px; border:2px solid #000;">
      <div style="margin-bottom:6px;">Current Room: <strong>${escapeHtml(room)}</strong> <a href="/chat-lite" class="btn-logout" style="text-decoration:none;margin-left:6px;">Go Global</a></div>
      <form method="GET" action="/chat-lite">
        <input type="text" name="room" class="field-box" style="margin-bottom:4px;" placeholder="Private Room ID" required>
        <input type="text" name="pass" class="field-box" style="margin-bottom:4px;" placeholder="Room Passcode" required>
        <button type="submit" class="btn-secondary">Join Private Room</button>
      </form>
    </div>

    <a href="/chat.html" class="btn-back">Full Version</a>
    <a href="/" class="btn-back" style="margin-left:6px;">Homepage</a>
  </div>
<script>
function toggleKoboBox(id) {
  var el = document.getElementById(id);
  if (!el) return;
  el.style.display = (el.style.display === "none" || !el.style.display) ? "block" : "none";
  if (id === "cab-mine" && el.style.display === "block" && !window.mineReady) initMines();
  if (id === "cab-code" && el.style.display === "block" && !window.codeReady) initCode();
}

var BS = String.fromCharCode(92);
var PET_ART = {
  "Byte-Fox": [
    ["  /" + BS + "_/" + BS + "  ", " ( o.o ) ", "  > ^ <  "].join("<br>"),
    ["  /" + BS + "_/" + BS + "  ", " (=^.^=) ", " /|   |" + BS + " "].join("<br>"),
    [" /" + BS + "___/" + BS + " ", "( [O.O] )", "/||===||" + BS].join("<br>")
  ],
  "Glitch-Cat": [
    ["  |" + BS + "_/|  ", " ( x_o ) ", "  (___)~ "].join("<br>"),
    ["  |" + BS + "_/|  ", " (#@_@#) ", " /|~~~|" + BS + "~"].join("<br>"),
    [" /" + BS + "___/" + BS + " ", "([X]_[O])", "<||###||>~"].join("<br>")
  ],
  "Shadow-Wisp": [
    ["   .-.   ", "  (o o)  ", "   '-'   "].join("<br>"),
    ["  .-~-.  ", " ( o_o ) ", "  '~~~'  "].join("<br>"),
    [" .--^--. ", "( [o_o] )", " '~vvv~' "].join("<br>")
  ],
  "Gold-Dragon": [
    ["  <^v^>  ", "  (o.o)  ", "  /___" + BS + "  "].join("<br>"),
    [" /" + BS + "^v^/" + BS + " ", " ( >.< ) ", " /|===|" + BS + " "].join("<br>"),
    ["/" + BS + "^V^/" + BS, "( [>.<] )", "<||\$\$\$||>"].join("<br>")
  ]
};


function loadPet() {
  try { var raw = localStorage.getItem("kobo_cyber_pet"); if (raw) pet = JSON.parse(raw); } catch (e) {}
  renderPet();
}
function savePet() {
  try { localStorage.setItem("kobo_cyber_pet", JSON.stringify(pet)); } catch (e) {}
}
function hatchPet(species) { pet = { sp: species, lvl: 1, xp: 0, hp: 100, wins: 0 }; savePet(); renderPet(); }
function resetPet() { pet = null; try { localStorage.removeItem("kobo_cyber_pet"); } catch (e) {} renderPet(); }

function renderPet() {
  var sel = document.getElementById("pet-select"), lab = document.getElementById("pet-lab");
  if (!sel || !lab) return;
  if (!pet) { sel.style.display = "block"; lab.style.display = "none"; return; }
  sel.style.display = "none"; lab.style.display = "block";
  var stage = pet.lvl >= 5 ? 2 : (pet.lvl >= 3 ? 1 : 0);
  var rank = stage === 2 ? "BOSS" : (stage === 1 ? "CHAMPION" : "ROOKIE");
  document.getElementById("pet-header").innerHTML = pet.sp + " [" + rank + " Lv." + pet.lvl + "]";
  document.getElementById("pet-art").innerHTML = PET_ART[pet.sp][stage];
  document.getElementById("pet-stats").innerHTML = "HP: " + pet.hp + "/100 | XP: " + pet.xp + "/30 | Wins: " + pet.wins;
  var share = document.getElementById("pet-share-msg");
  if (share) share.value = "[CYBER-HATCH] " + pet.sp + " (Lv." + pet.lvl + " " + rank + " | " + pet.wins + " Bug Wins)";
}

function petAction(act) {
  if (!pet) return;
  if (act === "feed") { pet.hp = Math.min(100, pet.hp + 20); pet.xp += 5; document.getElementById("pet-log").innerHTML = "Fed Data Packet! +20 HP, +5 XP"; }
  else { pet.xp += 10; document.getElementById("pet-log").innerHTML = "Debugged Memory! +10 XP"; }
  if (pet.xp >= 30) { pet.lvl += 1; pet.xp -= 30; pet.hp = 100; document.getElementById("pet-log").innerHTML = "LEVEL UP! Now Lv." + pet.lvl + "!"; }
  savePet(); renderPet();
}

function fightMove(move) {
  if (!pet) return;
  var moves = ["OVERCLOCK", "FIREWALL", "GLITCH"], cpu = moves[Math.floor(Math.random() * 3)], log = document.getElementById("pet-log");
  if (move === cpu) { log.innerHTML = "Tie! Bug used " + cpu + "."; }
  else if ((move === "OVERCLOCK" && cpu === "GLITCH") || (move === "FIREWALL" && cpu === "OVERCLOCK") || (move === "GLITCH" && cpu === "FIREWALL")) {
    pet.wins += 1; pet.xp += 15; log.innerHTML = "WIN! " + move + " beats " + cpu + "! +15 XP";
    if (pet.xp >= 30) { pet.lvl += 1; pet.xp -= 30; pet.hp = 100; }
  } else { pet.hp = Math.max(10, pet.hp - 15); log.innerHTML = "HIT! Bug's " + cpu + " beat " + move + " (-15 HP)."; }
  savePet(); renderPet();
}

var mines = [], revealed = [], flagged = [], flagMode = false, mineOver = false;
function toggleFlagMode() { flagMode = !flagMode; document.getElementById("btn-flag-mode").innerHTML = "Tap: " + (flagMode ? "FLAG [!]" : "REVEAL"); }
function initMines() {
  window.mineReady = true; mines = []; revealed = []; flagged = []; mineOver = false;
  for (var i = 0; i < 36; i++) { mines[i] = 0; revealed[i] = 0; flagged[i] = 0; }
  var placed = 0; while (placed < 6) { var r = Math.floor(Math.random() * 36); if (!mines[r]) { mines[r] = 1; placed++; } }
  document.getElementById("mine-status").innerHTML = "Avoid 6 Bugs!"; drawMines();
}
function drawMines() {
  var b = document.getElementById("mine-board"); b.innerHTML = "";
  for (var r = 0; r < 6; r++) {
    var row = document.createElement("div"); row.style.display = "table-row";
    for (var c = 0; c < 6; c++) {
      (function(idx) {
        var cell = document.createElement("div");
        cell.style.cssText = "display:table-cell;width:38px;height:38px;border:2px solid #000;text-align:center;vertical-align:middle;font-weight:bold;background:" + (revealed[idx] ? "#fff" : "#ddd");
        if (revealed[idx]) { if (mines[idx]) cell.innerHTML = "X"; else { var n = countAdj(idx); cell.innerHTML = n ? n : "."; } }
        else if (flagged[idx]) cell.innerHTML = "!";
        cell.onclick = function() { tapMine(idx); }; row.appendChild(cell);
      })(r * 6 + c);
    }
    b.appendChild(row);
  }
}
function countAdj(idx) {
  var r = Math.floor(idx / 6), c = idx % 6, cnt = 0;
  for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) { var nr = r + dr, nc = c + dc; if (nr >= 0 && nr < 6 && nc >= 0 && nc < 6 && mines[nr * 6 + nc]) cnt++; }
  return cnt;
}
function tapMine(idx) {
  if (mineOver || revealed[idx]) return;
  if (flagMode) { flagged[idx] = !flagged[idx]; drawMines(); return; }
  if (flagged[idx]) return;
  revealed[idx] = 1;
  if (mines[idx]) { mineOver = true; for (var i = 0; i < 36; i++) if (mines[i]) revealed[i] = 1; document.getElementById("mine-status").innerHTML = "BOOM! Hit a Bug!"; }
  else { var safe = 0; for (var j = 0; j < 36; j++) if (revealed[j] && !mines[j]) safe++; if (safe === 30) { mineOver = true; document.getElementById("mine-status").innerHTML = "CLEARED!"; } }
  drawMines();
}

var secretCode = "", curGuess = "", tries = 0;
function initCode() {
  window.codeReady = true; secretCode = ""; curGuess = ""; tries = 0;
  for (var i = 0; i < 4; i++) secretCode += Math.floor(Math.random() * 10);
  document.getElementById("code-history").innerHTML = "";
  var pad = document.getElementById("code-pad"); pad.innerHTML = "";
  for (var d = 0; d <= 9; d++) {
    (function(digit) {
      var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn-secondary"; btn.style.margin = "2px"; btn.innerHTML = digit;
      btn.onclick = function() { if (curGuess.length < 4) { curGuess += digit; updateCodeDisp(); } }; pad.appendChild(btn);
    })(d);
  }
  updateCodeDisp();
}
function updateCodeDisp() { var out = []; for (var i = 0; i < 4; i++) out.push(curGuess[i] || "_"); document.getElementById("code-display").innerHTML = out.join(" "); }
function codeClear() { curGuess = ""; updateCodeDisp(); }
function codeGuess() {
  if (curGuess.length < 4 || tries >= 7) return;
  tries++;
  var ok = 0, usedS = [], usedG = [], tags = [];
  for (var i = 0; i < 4; i++) {
    if (curGuess[i] === secretCode[i]) {
      ok++; usedS[i] = usedG[i] = 1;
      tags[i] = "<b>[" + curGuess[i] + ":OK]</b>";
    }
  }
  for (var a = 0; a < 4; a++) {
    if (usedG[a]) continue;
    var found = false;
    for (var b = 0; b < 4; b++) {
      if (!usedS[b] && curGuess[a] === secretCode[b]) {
        usedS[b] = 1; found = true; break;
      }
    }
    tags[a] = found ? "[" + curGuess[a] + ":?]" : "[" + curGuess[a] + ":X]";
  }
  var h = document.getElementById("code-history");
  h.innerHTML = "<div>#" + tries + ": " + tags.join(" ") + "</div>" + h.innerHTML;
  if (ok === 4) h.innerHTML = "<div><strong>ACCESS GRANTED! Code was " + secretCode + "!</strong></div>" + h.innerHTML;
  else if (tries >= 7) h.innerHTML = "<div><strong>LOCKED OUT! Code was " + secretCode + ".</strong></div>" + h.innerHTML;
  curGuess = ""; updateCodeDisp();
}
var feedBox = document.getElementById("chat-feed");
if (feedBox) feedBox.scrollTop = feedBox.scrollHeight;
loadPet();
</script>
</body>
</html>`);
}

function htmlResponse(html) {
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

function parseCookies(cookieHeader) {
  const list = {};
  cookieHeader.split(";").forEach(c => {
    const parts = c.split("=");
    if (parts.length >= 2) {
      list[parts[0].trim()] = decodeURIComponent(parts.slice(1).join("=").trim());
    }
  });
  return list;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
