// --- CHAT-MAFIA (LIVE MULTIPLAYER + CROSS-PLAY WITH KOBO) ---
var mafiaPollTimer = null;
var MAFIA_BOTS = ["idkGPT", "celiaseesallGPT", "shadowGPT", "thecoderbossGPT"];

function toggleChatMafia() {
    var cab = document.getElementById("mafia-cabinet");
    if (!cab) return;
    cab.classList.toggle("hidden");
    if (!cab.classList.contains("hidden")) {
        refreshMafiaUI();
        if (!mafiaPollTimer) mafiaPollTimer = setInterval(refreshMafiaUI, 4000);
    } else if (mafiaPollTimer) {
        clearInterval(mafiaPollTimer);
        mafiaPollTimer = null;
    }
}

async function getMafiaRow() {
    var tok = localStorage.getItem("sb_token");
    if (!tok) return null;
    var res = await fetch(SUPABASE_URL + "/rest/v1/kobo_mafia?id=eq.1", {
        headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + tok }
    });
    if (!res.ok) return null;
    var rows = await res.json();
    return (rows && rows[0]) || null;
}

async function refreshMafiaUI() {
    var g = await getMafiaRow();
    if (!g) return;
    var me = (document.getElementById("current-user-display").innerText || "").trim();
    var players = Array.isArray(g.players) ? g.players : [];
    var hackers = Array.isArray(g.hackers) ? g.hackers : [];
    var votes = (g.votes && typeof g.votes === "object") ? g.votes : {};
    var inGame = players.indexOf(me) !== -1;
    var isHacker = hackers.indexOf(me) !== -1;

    document.getElementById("mafia-event-box").innerText = g.last_event || "Lobby open!";
    var roleBox = document.getElementById("mafia-role-box");
    var ctrl = document.getElementById("mafia-controls");

    if (g.status === "lobby") {
        roleBox.innerHTML = "Players (" + players.length + "): <b style='color:#00f0ff;'>" + (players.join(", ") || "None") + "</b>";
        ctrl.innerHTML =
            "<button class='btn-arcade' onclick=\"mafiaAct('join')\">➕ Join Lobby</button>" +
            "<button class='btn-arcade' onclick=\"mafiaAct('add_bot')\">🤖 + Add AI Bot</button>" +
            (players.length >= 3 ? "<button class='btn-arcade' style='background:#00ff88;color:#000;' onclick=\"mafiaAct('start')\">▶ Start Round</button>" : "<span style='color:#aaa;'>Need 3+ players</span>");
    } else if (g.status === "playing") {
        roleBox.innerHTML = (inGame
            ? (isHacker ? "<div style='background:#550000;border:1px solid #ff4444;padding:5px;color:#ff8888;font-weight:bold;'>🕵️ SECRET ROLE: HACKER (SABOTEUR)</div>" : "<div style='background:#0a2e1f;border:1px solid #00ff88;padding:5px;color:#00ff88;font-weight:bold;'>🛡️ ROLE: CREWMATE</div>")
            : "<i>Spectating round...</i>") +
            "<div style='margin-top:5px;'>Tasks: <b>" + g.tasks_done + "/" + g.tasks_goal + "</b> | Sabotages: <b style='color:#ff4444;'>" + g.sabotages + "/5</b></div>";
        ctrl.innerHTML = inGame
            ? "<button class='btn-arcade' onclick=\"mafiaAct('task')\">✅ Complete Task</button>" +
              (isHacker ? "<button class='btn-arcade' style='background:#ff4444;color:#fff;' onclick=\"mafiaAct('sabotage')\">💣 Sabotage!</button>" : "") +
              "<button class='btn-arcade' style='background:#ffd700;color:#000;' onclick=\"mafiaAct('call_vote')\">🚨 Emergency Vote</button>"
            : "";
    } else if (g.status === "voting") {
        roleBox.innerHTML = "<b style='color:#ffd700;'>🚨 EMERGENCY VOTE (" + Object.keys(votes).length + "/" + players.length + " voted)</b>";
        ctrl.innerHTML = (inGame && !votes[me])
            ? players.map(function(p) { return "<button class='btn-arcade' onclick=\"mafiaAct('vote','" + p + "')\">Vote " + p + "</button>"; }).join("")
            : "<i>" + (inGame ? "Vote locked in! Waiting on others..." : "Spectating vote...") + "</i>";
    } else {
        roleBox.innerHTML = "<b style='color:#00ff88;'>🏁 ROUND OVER!</b>";
        ctrl.innerHTML = "<button class='btn-arcade' onclick=\"mafiaAct('reset')\">🔄 Back to Lobby</button>";
    }
}

async function mafiaAct(act, target) {
    var g = await getMafiaRow();
    var tok = localStorage.getItem("sb_token");
    if (!g || !tok) return;
    var me = (document.getElementById("current-user-display").innerText || "").trim();
    var players = Array.isArray(g.players) ? g.players.slice() : [];
    var hackers = Array.isArray(g.hackers) ? g.hackers.slice() : [];
    var votes = (g.votes && typeof g.votes === "object") ? Object.assign({}, g.votes) : {};
    var status = g.status, tasks_done = g.tasks_done, tasks_goal = g.tasks_goal, sabotages = g.sabotages, last_event = g.last_event;

    if (act === "join" && status === "lobby") {
        if (players.indexOf(me) === -1) players.push(me);
        last_event = me + " joined the lobby! (" + players.length + " ready)";
    } else if (act === "add_bot" && status === "lobby") {
        var avail = MAFIA_BOTS.find(function(b) { return players.indexOf(b) === -1; });
        if (avail) { players.push(avail); last_event = avail + " [AI] joined the lobby!"; }
    } else if (act === "start" && status === "lobby" && players.length >= 3) {
        var shuf = players.slice().sort(function() { return Math.random() - 0.5; });
        var nH = players.length >= 13 ? 3 : (players.length >= 7 ? 2 : 1);
        hackers = shuf.slice(0, nH); status = "playing"; tasks_done = 0; tasks_goal = players.length * 10; sabotages = 0; votes = {};
        last_event = "ROUND STARTED! " + players.length + " players, " + nH + " secret Hacker(s)!";
    } else if (act === "task" && status === "playing" && players.indexOf(me) !== -1) {
        tasks_done += 1; last_event = me + " completed a task! (" + tasks_done + "/" + tasks_goal + ")";
        players.forEach(function(p) {
            if (MAFIA_BOTS.indexOf(p) !== -1) {
                if (hackers.indexOf(p) !== -1 && Math.random() < 0.5) { sabotages += 1; last_event += " | ALERT: System sabotaged! (" + sabotages + "/5)"; }
                else { tasks_done += 1; }
            }
        });
        if (sabotages >= 5) { status = "ended"; last_event = "HACKERS WIN by Sabotage! Hackers were: " + hackers.join(", "); }
        else if (tasks_done >= tasks_goal) { status = "ended"; last_event = "CREWMATES WIN! Tasks complete! Hackers were: " + hackers.join(", "); }
    } else if (act === "sabotage" && status === "playing" && hackers.indexOf(me) !== -1) {
        sabotages += 1; last_event = "CRITICAL SABOTAGE! (" + sabotages + "/5)";
        if (sabotages >= 5) { status = "ended"; last_event = "HACKERS WIN by Sabotage! Hackers were: " + hackers.join(", "); }
    } else if (act === "call_vote" && status === "playing" && players.indexOf(me) !== -1) {
        status = "voting"; votes = {};
        for (var i = 0; i < players.length; i++) {
            var p = players[i];
            if (MAFIA_BOTS.indexOf(p) !== -1) {
                var isH = hackers.indexOf(p) !== -1;
                var tgts = players.filter(function(t) { return t !== p && (!isH || hackers.indexOf(t) === -1); });
                var pick = tgts[Math.floor(Math.random() * tgts.length)] || players.find(function(t) { return t !== p; });
                votes[p] = pick;
                var botCfg = AI_BOTS[p.toLowerCase()];
                if (botCfg) {
                    var hint = isH ? "You are secretly the HACKER in Chat-Mafia! Lie and frame someone in 1 short sentence." : "You are an innocent CREWMATE in Chat-Mafia! Accuse who seems sus in 1 short sentence.";
                    var line = await askRealAI(botCfg.personality + " " + hint, "Players: " + players.join(", ") + ". Sabotages: " + sabotages + "/5. You voted for " + pick + ". Explain why!", "MafiaGame", "global");
                    if (line) {
                        await fetch(SUPABASE_URL + "/rest/v1/online_chat", {
                            method: "POST", headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY, "Authorization": "Bearer " + tok },
                            body: JSON.stringify({ name: p, message: "[BOT:" + p + "] (Chat-Mafia) " + line, role: "user", room_id: "global" })
                        });
                    }
                }
            }
        }
        last_event = "EMERGENCY MEETING called by " + me + "! Cast your votes!";
    } else if (act === "vote" && status === "voting" && players.indexOf(me) !== -1 && target) {
        votes[me] = target; last_event = me + " voted! (" + Object.keys(votes).length + "/" + players.length + " votes in)";
        if (Object.keys(votes).length >= players.length) {
            var cnt = {}; Object.keys(votes).forEach(function(k) { cnt[votes[k]] = (cnt[votes[k]] || 0) + 1; });
            var ej = Object.keys(cnt).sort(function(a, b) { return cnt[b] - cnt[a]; })[0];
            players = players.filter(function(x) { return x !== ej; });
            var wasH = hackers.indexOf(ej) !== -1;
            hackers = hackers.filter(function(x) { return x !== ej; });
            if (hackers.length === 0) { status = "ended"; last_event = ej + " was a HACKER! CREWMATES WIN!"; }
            else if (players.length <= hackers.length + 1) { status = "ended"; last_event = ej + " was innocent! HACKERS WIN!"; }
            else { status = "playing"; votes = {}; last_event = ej + " was ejected (" + (wasH ? "WAS A HACKER!" : "NOT a hacker") + "). Round continues!"; }
        }
    } else if (act === "reset") {
        status = "lobby"; players = []; hackers = []; tasks_done = 0; sabotages = 0; votes = {}; last_event = "Lobby reset! Tap Join to play.";
    }

    await fetch(SUPABASE_URL + "/rest/v1/kobo_mafia?id=eq.1", {
        method: "PATCH", headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY, "Authorization": "Bearer " + tok },
        body: JSON.stringify({ status: status, players: players, hackers: hackers, tasks_done: tasks_done, tasks_goal: tasks_goal, sabotages: sabotages, votes: votes, last_event: last_event })
    });
    refreshMafiaUI();
}
