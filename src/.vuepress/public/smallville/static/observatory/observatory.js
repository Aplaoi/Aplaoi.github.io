/* global window, document, fetch, encodeURIComponent */
(function () {
  "use strict";

  const root = document.getElementById("obs-app");
  if (!root) return;

  const state = {
    currentStep: Number(root.dataset.step) || 0,
    currentTime: "",
    activeName: "",
    activeNameOs: "",
    personaData: null,
    drawerTab: "plan",
    lastByPersona: {},
    events: [],
    eventsDirty: false,
    chatThreads: {},
    chatSending: false,
    chatError: "",
    opened: false
  };

  const el = {
    step: document.getElementById("obs-step"),
    stepLabel: document.getElementById("obs-step-label"),
    now: document.getElementById("obs-now"),
    progress: document.getElementById("obs-progress"),
    eventList: document.getElementById("obs-event-list"),
    eventCount: document.getElementById("obs-event-count"),
    focusTitle: document.getElementById("obs-focus-title"),
    focusDetail: document.getElementById("obs-focus-detail"),
    search: document.getElementById("obs-search"),
    drawer: document.getElementById("obs-drawer"),
    drawerName: document.getElementById("obs-drawer-name"),
    drawerBody: document.getElementById("obs-drawer-body"),
    close: document.getElementById("obs-drawer-close"),
    clock: document.getElementById("game-time-content")
  };

  const TAB_LABELS = [
    ["plan", "今日计划"],
    ["memory", "记忆流"],
    ["spatial", "空间记忆"],
    ["chat", "对话"]
  ];

  const displayMode = root.dataset.mode || "simulate";

  function applyMode() {
    if (displayMode !== "replay") return;
    const pill = document.getElementById("obs-status-pill");
    const label = document.getElementById("obs-status");
    if (label) label.textContent = "回放模式";
    if (pill) pill.className = "obs-pill blue";
  }

  function applyFolds() {
    ["left", "right"].forEach(function (side) {
      const saved = window.localStorage && window.localStorage.getItem("smallville-fold-" + side);
      if (saved === "1") setFold(side, true, false);
    });
  }

  function setFold(side, collapsed, persist) {
    const panel = document.querySelector(".obs-" + side);
    if (!panel) return;
    panel.classList.toggle("collapsed", collapsed);
    const button = panel.querySelector("[data-fold]");
    if (button) {
      button.setAttribute("aria-expanded", collapsed ? "false" : "true");
      button.title = collapsed ? "展开" : "收起";
    }
    if (persist !== false && window.localStorage) {
      window.localStorage.setItem("smallville-fold-" + side, collapsed ? "1" : "0");
    }
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function shortTime(value) {
    const text = String(value || "");
    const match = text.match(/(\d{1,2}:\d{2})/);
    return match ? match[1] : text;
  }

  function formatGameTime(value) {
    const text = String(value || "").trim();
    const months = {
      January: "01", February: "02", March: "03", April: "04", May: "05", June: "06",
      July: "07", August: "08", September: "09", October: "10", November: "11", December: "12"
    };
    const match = text.match(/([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4}),?\s+(\d{1,2}:\d{2})/);
    if (match) {
      return (
        match[3] +
        "-" +
        (months[match[1]] || match[1]) +
        "-" +
        String(match[2]).padStart(2, "0") +
        " " +
        match[4]
      );
    }
    return text;
  }

  function actionLabel(action) {
    const value = String(action || "").trim();
    const lower = value.toLowerCase();
    if (!value) return "空闲";
    if (lower.includes("getting ready for bed") || lower.includes("ready for bed")) return "准备睡觉";
    if (lower.includes("sleep")) return "睡觉";
    if (lower.includes("breakfast")) return "吃早餐";
    if (lower.includes("lunch")) return "吃午餐";
    if (lower.includes("dinner")) return "吃晚餐";
    if (lower.includes("reading") || lower.startsWith("read ")) return "阅读";
    if (lower.includes("writing") || lower.startsWith("write ")) return "写作";
    if (lower.includes("walking") || lower.startsWith("walk ")) return "步行";
    if (lower.includes("taking the bus") || lower.includes("bus")) return "坐公交";
    if (lower.includes("chatting") || lower.startsWith("chat ")) return "交谈";
    if (lower.includes("cooking") || lower.startsWith("cook ")) return "做饭";
    if (lower.includes("opening")) return "开店";
    if (lower.includes("serving")) return "接待顾客";
    if (lower.includes("preparing")) return "准备";
    if (lower.includes("watching")) return "观看";
    if (lower.includes("cleaning")) return "打扫";
    if (lower.includes("taking a break") || lower.includes("break")) return "休息";
    return value.length > 28 ? value.slice(0, 27) + "…" : value;
  }

  function splitDescription(description) {
    const value = String(description || "").trim();
    if (value.includes(" @ ")) {
      const parts = value.split(" @ ");
      return { action: parts[0].trim(), location: parts.slice(1).join(" @ ").trim() };
    }
    return { action: value, location: "" };
  }

  function formatLocation(location) {
    return String(location || "")
      .replace(/^the Ville:/, "")
      .replace(/:/g, " · ")
      .trim();
  }

  function statusFor(action) {
    const lower = String(action || "").toLowerCase();
    if (lower.includes("sleep") || lower.includes("bed")) return { label: "休息", tone: "" };
    if (lower.includes("chat") || lower.includes("talk")) return { label: "社交", tone: "orange" };
    if (lower.includes("read") || lower.includes("study") || lower.includes("write") || lower.includes("research")) {
      return { label: "学习", tone: "blue" };
    }
    if (lower.includes("walk") || lower.includes("commute")) return { label: "通勤", tone: "blue" };
    if (lower.includes("bus")) return { label: "通勤", tone: "blue" };
    return { label: "在线", tone: "" };
  }

  function onFrame(frame) {
    if (!frame || !frame.personas) return;
    state.currentStep = Number(frame.step) || state.currentStep;
    state.currentTime = frame.time || "";

    if (el.step) el.step.textContent = state.currentStep;
    if (el.stepLabel) el.stepLabel.textContent = "Step " + state.currentStep;
    if (el.clock) el.clock.textContent = formatGameTime(state.currentTime);
    if (el.now) el.now.textContent = formatGameTime(state.currentTime) || "运行中";
    if (el.progress) el.progress.style.width = state.currentStep > 0 ? "100%" : "2%";

    Object.keys(frame.personas).forEach(function (name) {
      const item = frame.personas[name] || {};
      const nameOs = name.replace(/ /g, "_");
      const parsed = splitDescription(item.description || "");
      const action = actionLabel(parsed.action);
      const location = formatLocation(parsed.location);
      const actionEl = document.getElementById("current_action__" + nameOs);
      if (actionEl) actionEl.textContent = action || "空闲";

      const row = document.querySelector('.obs-agent[data-persona="' + cssEscape(name) + '"]');
      if (row) {
        const badge = row.querySelector("[data-badge]");
        const status = statusFor(parsed.action || "");
        if (badge) {
          badge.textContent = status.label;
          badge.className = "obs-badge " + status.tone;
        }
      }

      const previous = state.lastByPersona[name] || {};
      if (previous.description !== item.description) {
        state.lastByPersona[name] = { description: item.description };
        const kind = item.chat && item.chat.length ? "chat" : "event";
        state.events.unshift({
          time: shortTime(state.currentTime),
          name: name,
          action: action,
          location: location,
          kind: kind
        });
        if (state.events.length > 24) state.events.length = 24;
        state.eventsDirty = true;
      }
    });

    if (state.eventsDirty) {
      state.eventsDirty = false;
      renderEvents();
    }
    if (state.opened && state.activeName && frame.personas[state.activeName]) {
      updateDrawerLive(frame.personas[state.activeName]);
    }
  }

  function cssEscape(value) {
    if (window.CSS && window.CSS.escape) return window.CSS.escape(value);
    return String(value).replace(/["\\]/g, "\\$&");
  }

  function renderEvents() {
    if (!el.eventList) return;
    if (!state.events.length) {
      el.eventList.innerHTML = '<div class="obs-empty">等待后端返回第一帧动作…</div>';
      if (el.eventCount) el.eventCount.textContent = "0 条";
      return;
    }
    el.eventList.innerHTML = state.events
      .slice(0, 12)
      .map(function (event) {
        const label = event.kind === "chat" ? "对话" : "观察";
        return (
          '<div class="obs-event"><span class="t">' +
          escapeHtml(event.time || "") +
          "</span><b>" +
          escapeHtml(event.name) +
          "</b> " +
          escapeHtml(event.action) +
          (event.location ? " · " + escapeHtml(event.location) : "") +
          '<span class="kind ' +
          event.kind +
          '">' +
          label +
          "</span></div>"
        );
      })
      .join("");
    if (el.eventCount) el.eventCount.textContent = state.events.length + " 条";
    if (el.focusTitle && state.events[0]) {
      el.focusTitle.textContent = state.events[0].name + " · " + state.events[0].action;
    }
    if (el.focusDetail && state.events[0]) {
      el.focusDetail.textContent = state.events[0].location || "正在小镇中活动";
    }
  }

  function openAgent(name) {
    if (!name) return;
    state.activeName = name;
    state.activeNameOs = name.replace(/ /g, "_");
    state.drawerTab = "plan";
    state.personaData = null;
    state.chatError = "";

    document.querySelectorAll(".obs-agent").forEach(function (row) {
      row.classList.toggle("active", row.dataset.persona === name);
    });
    if (el.drawerName) el.drawerName.textContent = name;
    if (el.drawer) {
      el.drawer.classList.add("open");
      el.drawer.setAttribute("aria-hidden", "false");
    }
    state.opened = true;
    if (el.drawerBody) {
      el.drawerBody.innerHTML = '<div class="obs-empty">正在读取 ' + escapeHtml(name) + " 的档案…</div>";
    }
    loadPersonaState(name);
  }

  function closeDrawer() {
    state.opened = false;
    if (el.drawer) {
      el.drawer.classList.remove("open");
      el.drawer.setAttribute("aria-hidden", "true");
    }
    document.querySelectorAll(".obs-agent").forEach(function (row) {
      row.classList.remove("active");
    });
  }

  async function loadPersonaState(name) {
    const nameOs = name.replace(/ /g, "_");
    const payload = (window.staticPersonas || {})[nameOs];
    if (!payload) {
      renderDrawerError("静态回放未包含该角色档案。");
      return;
    }
    if (state.activeName !== name) return;
    state.personaData = payload;
    renderDrawer();
  }

  function renderDrawerError(message) {
    if (!el.drawerBody) return;
    el.drawerBody.innerHTML = '<div class="obs-note">' + escapeHtml(message) + "</div>";
  }

  function renderDrawer() {
    if (!el.drawerBody || !state.personaData) return;
    const data = state.personaData;
    const scratch = data.scratch || {};
    const name = data.persona_name || state.activeName;
    const nameOs = data.persona_name_underscore || state.activeNameOs;
    const action = document.getElementById("current_action__" + nameOs);
    const location = document.getElementById("target_address__" + nameOs);
    const avatar = document.querySelector('.obs-agent[data-persona="' + cssEscape(name) + '"] img');
    const fullTemplate = root.dataset.fullStateUrl || "";
    const fullUrl = fullTemplate.replace("STEP", encodeURIComponent(String(state.currentStep))).replace("PERSONA", encodeURIComponent(nameOs));

    const role = [scratch.learned || scratch.innate || "Smallville 居民", scratch.age ? scratch.age + " 岁" : ""]
      .filter(Boolean)
      .join(" · ");

    const tabs = TAB_LABELS.map(function (item) {
      return (
        '<button class="obs-tab ' +
        (state.drawerTab === item[0] ? "on" : "") +
        '" data-obs-tab="' +
        item[0] +
        '">' +
        item[1] +
        "</button>"
      );
    }).join("");

    el.drawerBody.innerHTML =
      '<div class="obs-profile">' +
      '<img src="' +
      escapeHtml(avatar ? avatar.src : "") +
      '" alt="' +
      escapeHtml(name) +
      '" onerror="this.style.visibility=\'hidden\'">' +
      "<div><div style=\"font-size:16px;font-weight:800\">" +
      escapeHtml(name) +
      '</div><div class="role">' +
      escapeHtml(role) +
      '</div><div class="now">' +
      escapeHtml(action ? action.textContent : "等待同步") +
      "</div></div></div>" +
      '<div class="obs-tabs">' +
      tabs +
      "</div><div id=\"obs-tab-content\">" +
      renderTabContent(data) +
      "</div>" +
      (fullUrl
        ? '<a class="obs-link" href="' + escapeHtml(fullUrl) + '" target="_blank" rel="noopener">打开完整档案（新窗口）</a>'
        : "");

    if (state.drawerTab === "chat") {
      requestAnimationFrame(function () {
        const log = document.getElementById("obs-chat-log");
        if (log) log.scrollTop = log.scrollHeight;
      });
    }
  }

  function updateDrawerLive(item) {
    if (!item) return;
    const parsed = splitDescription(item.description || "");
    const now = document.querySelector(".obs-profile .now");
    if (now) now.textContent = actionLabel(parsed.action);
    const location = document.querySelector(".obs-profile .role");
    if (location && item.description) {
      // Keep the role line; the current location is shown in the plan header.
    }
  }

  function renderTabContent(data) {
    if (state.drawerTab === "memory") return renderMemories(data.nodes || []);
    if (state.drawerTab === "spatial") return renderSpatial(data.spatial || {});
    if (state.drawerTab === "chat") return renderChat(data);
    return renderPlan(data.scratch || {});
  }

  function renderPlan(scratch) {
    let plan = scratch.daily_req || scratch.daily_plan_req || [];
    if (typeof plan === "string") {
      plan = plan
        .split(/(?=\d+\))/)
        .map(function (item) {
          return item.trim();
        })
        .filter(Boolean);
    }
    if (!Array.isArray(plan) || !plan.length) {
      return '<div class="obs-empty">该角色还没有生成今日计划。</div>';
    }

    const items = plan
      .map(function (item, index) {
        const value = String(item).replace(/^\d+[).、\s]+/, "").trim();
        const timeMatch = value.match(/(\d{1,2}:\d{2}\s*(?:am|pm)?)/i);
        const time = timeMatch ? timeMatch[1].toUpperCase().replace(/\s+/g, "") : "";
        return (
          '<div class="obs-plan-item"><span class="time">' +
          escapeHtml(time || "今日") +
          "</span>" +
          escapeHtml(value) +
          "</div>"
        );
      })
      .join("");
    return '<div class="obs-card"><h4>今日计划</h4><div class="obs-plan">' + items + "</div></div>";
  }

  function nodeType(node) {
    const keywords = (node.keywords || []).map(function (k) {
      return String(k).toLowerCase();
    });
    if (keywords.indexOf("plan") >= 0 || String(node.predicate || "").toLowerCase() === "plan") return "计划";
    if (node.type === "thought") return "反思";
    if (node.type === "chat") return "对话";
    return "观察";
  }

  function nodeTime(node) {
    const created = String(node.created || "");
    const match = created.match(/(\d{1,2}:\d{2})/);
    return match ? match[1] : created;
  }

  function renderMemories(nodes) {
    const items = nodes
      .filter(function (node) {
        const text = String(node.embedding_key || node.description || "").toLowerCase();
        return text.indexOf("idle") < 0;
      })
      .slice(0, 80);
    if (!items.length) return '<div class="obs-empty">暂无记忆节点。</div>';
    return (
      '<div class="obs-card"><h4>记忆流 · 最近 ' +
      items.length +
      " 条</h4>" +
      items
        .map(function (node) {
          const importance = Number(node.poignancy) || 0;
          const impClass = importance >= 7 ? "high" : importance <= 4 ? "low" : "";
          return (
            '<div class="obs-mem"><div class="meta"><span>' +
            escapeHtml(nodeTime(node)) +
            ' · </span><span class="type">' +
            nodeType(node) +
            '</span><span class="imp ' +
            impClass +
            '">重要性 ' +
            importance +
            '</span></div><div class="txt">' +
            escapeHtml(node.description || node.embedding_key || "") +
            "</div></div>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function renderSpatial(spatial) {
    const rows = [];
    Object.keys(spatial || {}).forEach(function (world) {
      const sectors = spatial[world];
      if (!sectors || typeof sectors !== "object") return;
      Object.keys(sectors).forEach(function (sector) {
        const arenas = sectors[sector];
        const names = arenas && typeof arenas === "object" ? Object.keys(arenas) : [];
        rows.push(
          '<div class="obs-kv"><div class="k">' +
            escapeHtml(sector) +
            '</div><div class="v">' +
            escapeHtml(names.slice(0, 8).join(" / ")) +
            "</div></div>"
        );
      });
    });
    if (!rows.length) return '<div class="obs-empty">暂无空间记忆。</div>';
    return '<div class="obs-card"><h4>空间记忆 · 已探索</h4>' + rows.join("") + "</div>";
  }

  function getChatThread(name) {
    if (!state.chatThreads[name]) state.chatThreads[name] = [];
    return state.chatThreads[name];
  }

  function renderChat(data) {
    const name = data.persona_name || state.activeName;
    const nameOs = data.persona_name_underscore || state.activeNameOs;
    const thread = getChatThread(name);
    const liveChat = document.getElementById("chat__" + nameOs);
    const rawLive = liveChat ? liveChat.innerHTML : "";

    const messages = thread
      .map(function (message) {
        const isUser = message.role === "user";
        const evidence =
          message.evidence && message.evidence.length
            ? '<details class="obs-chat-evidence"><summary>依据的记忆 · ' +
              message.evidence.length +
              "</summary>" +
              message.evidence
                .map(function (item) {
                  return (
                    '<div class="ev"><b>' +
                    escapeHtml(item.type || "记忆") +
                    "</b> · " +
                    escapeHtml(item.time || "") +
                    "<br>" +
                    escapeHtml(item.text || "") +
                    "</div>"
                  );
                })
                .join("") +
              "</details>"
            : "";
        return (
          '<div class="obs-chat-item ' +
          (isUser ? "me" : "agent") +
          '"><div class="who">' +
          escapeHtml(isUser ? "记者（你）" : name) +
          "</div>" +
          escapeHtml(message.text || "") +
          evidence +
          "</div>"
        );
      })
      .join("");

    const typing = state.chatSending
      ? '<div class="obs-chat-item agent"><div class="who">' + escapeHtml(name) +
        '</div><span class="obs-chat-typing">正在检索记忆并组织语言…</span></div>'
      : "";
    const error = state.chatError
      ? '<div class="obs-chat-error">' + escapeHtml(state.chatError) + "</div>"
      : "";
    const history =
      rawLive && rawLive.indexOf("None at the moment") < 0
        ? '<details class="obs-chat-history"><summary>模拟器当前对话</summary><div class="obs-chat-item">' +
          rawLive +
          "</div></details>"
        : "";

    return (
      '<div class="obs-card obs-chat-card"><h4>与 ' +
      escapeHtml(name) +
      " 对话</h4>" +
      '<div class="obs-chat-log" id="obs-chat-log">' +
      (messages || '<div class="obs-empty">还没有对话。问问 TA 正在做什么，或对小镇的看法。</div>') +
      typing +
      error +
      "</div>" +
      '<div class="obs-chat-input-row">' +
      '<input id="obs-chat-input" class="obs-chat-input" maxlength="2000" placeholder="以本地记者身份问一句……" autocomplete="off">' +
      '<button class="obs-chat-send" data-action="send-chat"' +
      (state.chatSending ? " disabled" : "") +
      ">发送</button>" +
      "</div>" +
      history +
      "</div>" +
      '<div class="obs-note">对话会读取该角色存档中的记忆，并调用与 CLI 分析模式相同的检索与生成链路；' +
      "本轮对话是只读的，不会写回原始存档。</div>"
    );
  }

  async function sendChatMessage() {
    if (state.chatSending || !state.personaData) return;
    const input = document.getElementById("obs-chat-input");
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;

    const name = state.personaData.persona_name || state.activeName;
    const nameOs = state.personaData.persona_name_underscore || state.activeNameOs;
    const thread = getChatThread(name);
    const history = thread.slice(-8).map(function (message) {
      return { role: message.role, text: message.text };
    });
    thread.push({ role: "user", text: text });
    state.chatSending = true;
    state.chatError = "";
    input.value = "";
    renderDrawer();

    const template = root.dataset.chatUrl || "";
    const url = template.replace("PERSONA", encodeURIComponent(nameOs));

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: history })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || response.statusText);
      if (payload.blocked) {
        state.chatError = payload.reply || "该问题触发了安全评分限制。";
      } else {
        thread.push({
          role: "agent",
          text: payload.reply || "（没有生成回复）",
          evidence: payload.evidence || []
        });
      }
    } catch (error) {
      state.chatError = "对话请求失败：" + (error.message || error);
    } finally {
      state.chatSending = false;
      renderDrawer();
    }
  }

  /* ------------------------------------------------------------------ */
  /* events                                                              */
  /* ------------------------------------------------------------------ */
  document.addEventListener("click", function (event) {
    const fold = event.target.closest("[data-fold]");
    if (fold) {
      const side = fold.dataset.fold;
      const panel = document.querySelector(".obs-" + side);
      setFold(side, panel ? !panel.classList.contains("collapsed") : false, true);
      return;
    }
    const agent = event.target.closest(".obs-agent");
    if (agent) {
      openAgent(agent.dataset.persona);
      return;
    }
    const send = event.target.closest('[data-action="send-chat"]');
    if (send) {
      sendChatMessage();
      return;
    }
    const tab = event.target.closest("[data-obs-tab]");
    if (tab && state.personaData) {
      state.drawerTab = tab.dataset.obsTab;
      renderDrawer();
      return;
    }
    if (event.target.closest("#obs-drawer-close")) {
      closeDrawer();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeDrawer();
    if (event.target.id === "obs-chat-input" && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendChatMessage();
    }
  });

  if (el.search) {
    el.search.addEventListener("input", function () {
      const query = el.search.value.trim().toLowerCase();
      document.querySelectorAll(".obs-agent").forEach(function (row) {
        const text = (row.dataset.persona + " " + row.textContent).toLowerCase();
        row.style.display = !query || text.indexOf(query) >= 0 ? "" : "none";
      });
    });
  }

  if (el.close) el.close.addEventListener("click", closeDrawer);

  document.title = displayMode === "replay" ? "Smallville · 回放" : "Smallville · 观察台";
  applyMode();
  applyFolds();

  window.SmallvilleOverlay = {
    onFrame: onFrame,
    openAgent: openAgent
  };
})();