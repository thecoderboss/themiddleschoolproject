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
  let queryUrl = `${SUPABASE_URL}/rest/v1/online_chat?room_id=eq.${encodeURIComponent(room)}`;
  if (room !== "global") {
    queryUrl += `&room_password=eq.${encodeURIComponent(roomPass)}`;
  }
  const msgRes = await fetch(`${queryUrl}&select=*&order=created_at.desc&limit=25`, {
    headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${token}` }
  });
  const messages = await msgRes.json();

  let feedHtml = "<p><i>The board is empty.</i></p>";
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

    <div class="message-feed">${feedHtml}</div>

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
