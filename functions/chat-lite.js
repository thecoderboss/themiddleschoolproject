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
    headers: {
      "apikey": SUPABASE_KEY,
      "Authorization": `Bearer ${token}`
    }
  });

  const messages = await msgRes.json();

  let feedHtml = "<p><i>The board is empty.</i></p>";
  if (Array.isArray(messages) && messages.length > 0) {
    feedHtml = messages.reverse().map(m => {
      if (m.role === "system") {
        return `<div style="border:1px dashed #000;padding:4px;margin:4px 0;font-style:italic;">${escapeHtml(m.message)}</div>`;
      }
      const delBtn = (userRole === "admin" || userRole === "owner")
        ? `<form method="POST" action="/chat-lite" style="display:inline;margin-left:6px;">
             <input type="hidden" name="action" value="delete">
             <input type="hidden" name="msg_id" value="${m.id}">
             <input type="hidden" name="room" value="${escapeHtml(room)}">
             <input type="hidden" name="pass" value="${escapeHtml(roomPass)}">
             <button type="submit" style="font-size:12px;padding:2px 5px;border:1px solid #000;background:#fff;">[Delete]</button>
           </form>`
        : "";
      return `<div style="border-bottom:1px solid #000;padding:6px 0;">
        <b>${escapeHtml(m.name)}</b> [${escapeHtml(m.role || "user")}]: ${escapeHtml(m.message)} ${delBtn}
      </div>`;
    }).join("");
  }

  const refreshHref = room === "global"
    ? "/chat-lite"
    : `/chat-lite?room=${encodeURIComponent(room)}&pass=${encodeURIComponent(roomPass)}`;

  return htmlResponse(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Kobo Lite Chat</title>
  <style>
    body { font-family: monospace; font-size: 16px; margin: 3%; background: #fff; color: #000; }
    .wrap { max-width: 520px; margin: 0 auto; }
    .bar { border: 2px dashed #000; padding: 8px; margin-bottom: 10px; }
    .feed { border: 2px solid #000; padding: 8px; margin-bottom: 12px; }
    input { font-family: monospace; font-size: 16px; padding: 8px; border: 2px solid #000; width: 100%; box-sizing: border-box; margin: 4px 0; }
    .btn { font-family: monospace; font-size: 15px; padding: 8px 12px; border: 2px solid #000; background: #000; color: #fff; font-weight: bold; text-decoration: none; display: inline-block; margin: 3px 2px; }
    .btn-light { background: #fff; color: #000; }
  </style>
</head>
<body>
  <div class="wrap">
    <h3>KOBO LITE CHAT (${escapeHtml(room)})</h3>
    <div class="bar">
      User: <b>${escapeHtml(userEmail)}</b> (${escapeHtml(userRole)})<br>
      <a href="${refreshHref}" class="btn btn-light">Refresh Chat</a>
      <a href="/reader-lite.html" class="btn btn-light">Reader</a>
      <form method="POST" action="/chat-lite" style="display:inline;">
        <input type="hidden" name="action" value="logout">
        <button type="submit" class="btn">Log out</button>
      </form>
    </div>

    <div class="feed">${feedHtml}</div>

    <form method="POST" action="/chat-lite">
      <input type="hidden" name="action" value="send">
      <input type="hidden" name="room" value="${escapeHtml(room)}">
      <input type="hidden" name="pass" value="${escapeHtml(roomPass)}">
      <input type="text" name="message" placeholder="Type your message..." maxlength="200" required>
      <button type="submit" class="btn" style="width:100%;">Send Message</button>
    </form>

    <div style="border:2px solid #000;padding:8px;margin-top:12px;">
      <b>Switch Room:</b> <a href="/chat-lite">Go Global</a>
      <form method="GET" action="/chat-lite" style="margin-top:6px;">
        <input type="text" name="room" placeholder="Private Room ID" required>
        <input type="text" name="pass" placeholder="Room Passcode" required>
        <button type="submit" class="btn btn-light">Join Private Room</button>
      </form>
    </div>

    <p><a href="/chat.html">Full Version</a> | <a href="/">Homepage</a></p>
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
