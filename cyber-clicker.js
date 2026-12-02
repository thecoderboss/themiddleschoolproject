    // --- CYBER-CLICKER GAME ---
    var ccInterval = null;
    var ccBits = parseInt(localStorage.getItem("cc_bits") || "0");
    var ccCpc = parseInt(localStorage.getItem("cc_cpc") || "1");
    var ccCps = parseInt(localStorage.getItem("cc_cps") || "0");
    var ccCostClick = parseInt(localStorage.getItem("cc_cost_click") || "15");
    var ccCostBot = parseInt(localStorage.getItem("cc_cost_bot") || "25");
    var ccCostServer = parseInt(localStorage.getItem("cc_cost_server") || "120");
    var ccCostAI = parseInt(localStorage.getItem("cc_cost_ai") || "500");

    function saveClickerData() {
        localStorage.setItem("cc_bits", ccBits);
        localStorage.setItem("cc_cpc", ccCpc);
        localStorage.setItem("cc_cps", ccCps);
        localStorage.setItem("cc_cost_click", ccCostClick);
        localStorage.setItem("cc_cost_bot", ccCostBot);
        localStorage.setItem("cc_cost_server", ccCostServer);
        localStorage.setItem("cc_cost_ai", ccCostAI);
    }

    function updateClickerUI() {
        document.getElementById("cc-bits").innerText = Math.floor(ccBits);
        document.getElementById("cc-cpc").innerText = ccCpc;
        document.getElementById("cc-cps").innerText = ccCps;
        document.getElementById("cc-cost-click").innerText = ccCostClick;
        document.getElementById("cc-cost-bot").innerText = ccCostBot;
        document.getElementById("cc-cost-server").innerText = ccCostServer;
        document.getElementById("cc-cost-ai").innerText = ccCostAI;
    }

    function toggleCyberClicker() {
        var box = document.getElementById("clicker-cabinet");
        box.classList.toggle("hidden");
        updateClickerUI();
        if (!box.classList.contains("hidden")) {
            if (!ccInterval) {
                ccInterval = setInterval(function() {
                    if (ccCps > 0) {
                        ccBits += ccCps;
                        updateClickerUI();
                        saveClickerData();
                    }
                }, 1000);
            }
        } else {
            clearInterval(ccInterval);
            ccInterval = null;
        }
    }

    function clickCyberCore() {
        ccBits += ccCpc;
        updateClickerUI();
        saveClickerData();
    }

    function buyClickUpgrade() {
        if (ccBits >= ccCostClick) {
            ccBits -= ccCostClick;
            ccCpc += 1;
            ccCostClick = Math.floor(ccCostClick * 1.5);
            updateClickerUI();
            saveClickerData();
        }
    }

    function buyAutoUpgrade() {
        if (ccBits >= ccCostBot) {
            ccBits -= ccCostBot;
            ccCps += 1;
            ccCostBot = Math.floor(ccCostBot * 1.5);
            updateClickerUI();
            saveClickerData();
        }
    }

    function buyServerUpgrade() {
        if (ccBits >= ccCostServer) {
            ccBits -= ccCostServer;
            ccCps += 5;
            ccCostServer = Math.floor(ccCostServer * 1.5);
            updateClickerUI();
            saveClickerData();
        }
    }

    function buyAIUpgrade() {
        if (ccBits >= ccCostAI) {
            ccBits -= ccCostAI;
            ccCps += 20;
            ccCostAI = Math.floor(ccCostAI * 1.6);
            updateClickerUI();
            saveClickerData();
        }
    }

    function resetCyberClicker() {
        if (!confirm("Reset all your Cyber-Clicker progress?")) return;
        ccBits = 0; ccCpc = 1; ccCps = 0;
        ccCostClick = 15; ccCostBot = 25; ccCostServer = 120; ccCostAI = 500;
        saveClickerData();
        updateClickerUI();
    }
    function postClickerScore() {
        var msgBox = document.getElementById("user-msg");
        msgBox.value = "⚡ [Cyber-Clicker] Bits: " + Math.floor(ccBits) + " (" + ccCps + " bits/sec | +" + ccCpc + "/click)";
        submitRequestMessage();
    }
