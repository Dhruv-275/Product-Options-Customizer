(function () {
  "use strict";

  if (window.__PC_CUSTOMIZER_INIT__) {
    return;
  }
  window.__PC_CUSTOMIZER_INIT__ = true;

  var SESSION_STORAGE_PREFIX = "pc_customizer_draft_";
  var ANALYTICS_SESSION_KEY = "pc_customizer_sid";

  function getSessionId() {
    try {
      var sid = sessionStorage.getItem(ANALYTICS_SESSION_KEY);
      if (!sid) {
        sid = "pcs_" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        sessionStorage.setItem(ANALYTICS_SESSION_KEY, sid);
      }
      return sid;
    } catch (e) {
      return "pcs_anon";
    }
  }

  function normalizeId(val) {
    if (!val) return "";
    var s = String(val).trim();
    var m = s.match(/\/(\d+)$/);
    return m ? m[1] : s;
  }

  function sanitizeHtml(input) {
    if (!input || typeof input !== "string") return "";
    var template = document.createElement("template");
    template.innerHTML = input;
    var blocked = template.content.querySelectorAll(
      "script,iframe,object,embed,applet,meta,link,style,form,input,button,textarea,select,svg,math,base",
    );
    blocked.forEach(function (el) {
      el.remove();
    });
    template.content.querySelectorAll("*").forEach(function (el) {
      Array.from(el.attributes).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        var val = (attr.value || "").trim().toLowerCase();
        if (name.startsWith("on") || val.startsWith("javascript:") || val.startsWith("vbscript:")) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return template.innerHTML;
  }

  function formatMoney(amount, currency) {
    var safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: currency || "USD",
      }).format(safe);
    } catch (e) {
      return (currency || "USD") + " " + safe.toFixed(2);
    }
  }

  function evaluateRule(rule, values) {
    if (!rule || !rule.fieldKey) return true;
    var raw = values[rule.fieldKey];
    var op = rule.operator || "equals";
    var target = rule.value == null ? "" : String(rule.value);
    var norm = raw == null ? "" : Array.isArray(raw) ? raw.join(",") : String(raw);

    if (op === "is_empty") return !raw || (Array.isArray(raw) ? raw.length === 0 : String(raw).trim() === "");
    if (op === "is_not_empty") return Boolean(raw && (Array.isArray(raw) ? raw.length > 0 : String(raw).trim() !== ""));
    if (op === "equals") {
      if (Array.isArray(raw)) return raw.map(String).includes(target);
      return norm.toLowerCase() === target.toLowerCase();
    }
    if (op === "not_equals") {
      if (Array.isArray(raw)) return !raw.map(String).includes(target);
      return norm.toLowerCase() !== target.toLowerCase();
    }
    if (op === "contains") return norm.toLowerCase().includes(target.toLowerCase());
    if (op === "not_contains") return !norm.toLowerCase().includes(target.toLowerCase());
    if (op === "greater_than") return Number(raw) > Number(target);
    if (op === "less_than") return Number(raw) < Number(target);
    return true;
  }

  function evaluateConditions(cond, values) {
    if (!cond || !cond.enabled) return true;
    var rules = Array.isArray(cond.rules) ? cond.rules : [];
    if (!rules.length) return true;
    if (cond.match === "any") return rules.some(function (r) { return evaluateRule(r, values); });
    return rules.every(function (r) { return evaluateRule(r, values); });
  }

  function resolveMatchingOptionSets(optionSets, productId, collectionIds) {
    var pid = normalizeId(productId);
    var cids = new Set((collectionIds || []).map(normalizeId).filter(Boolean));
    var seen = new Set();
    var matched = [];

    (optionSets || []).forEach(function (os) {
      var id = String(os.id || os._id || "");
      if (!id || seen.has(id)) return;
      var exProd = new Set((os.excludedProducts || []).map(function (p) { return normalizeId(p.id || p); }));
      if (exProd.has(pid)) return;

      var incProd = new Set((os.productAssignments || []).map(function (p) { return normalizeId(p.id || p); }));
      var reason = "";
      if (incProd.has(pid)) {
        reason = "product";
      } else {
        var exCol = (os.excludedCollections || []).map(function (c) { return normalizeId(c.id || c); });
        if (exCol.some(function (c) { return cids.has(c); })) return;
        var incCol = (os.collectionAssignments || []).map(function (c) { return normalizeId(c.id || c); });
        if (incCol.some(function (c) { return cids.has(c); })) {
          reason = "collection";
        } else if (os.assignmentMode === "all") {
          reason = "all";
        }
      }

      if (reason) {
        seen.add(id);
        matched.push(os);
      }
    });

    matched.sort(function (a, b) {
      return (Number(a.priority) || 100) - (Number(b.priority) || 100);
    });
    return matched;
  }

  function calculateEstimate(optionSet, values, basePrice) {
    var calc = optionSet.calculationSettings || {};
    if (calc.enabled === false) return { addOn: 0, breakdown: [] };
    var addOn = 0;
    var breakdown = [];
    var fields = optionSet.fields || [];

    fields.forEach(function (f) {
      var key = f.fieldKey || f.id;
      if (!evaluateConditions(f.conditions, values)) return;
      var val = values[key];

      if (Array.isArray(f.options) && f.options.length) {
        var selected = Array.isArray(val) ? val : val ? [val] : [];
        selected.forEach(function (sv) {
          var opt = f.options.find(function (o) { return String(o.value) === String(sv) || String(o.label) === String(sv); });
          if (opt && Number(opt.price) > 0) {
            var amt = opt.priceType === "percentage" ? (basePrice * Number(opt.price)) / 100 : Number(opt.price);
            addOn += amt;
            breakdown.push({ label: f.label + " (" + opt.label + ")", amount: amt });
          }
        });
      }

      if (f.pricing && f.pricing.enabled && Number(f.pricing.amount) > 0) {
        var rate = Number(f.pricing.amount);
        var mode = f.pricing.mode || "fixed";
        var delta = 0;
        if (f.type === "switch") {
          if (val === true || val === "true") delta = mode === "percentage" ? (basePrice * rate) / 100 : rate;
        } else if (f.type === "dimension") {
          if (val && Number(val.width) > 0 && Number(val.height) > 0) {
            var area = Number(val.width) * Number(val.height);
            delta = mode === "volume" ? area * (Number(val.depth) || 1) * rate : mode === "fixed" ? rate : area * rate;
          }
        } else if (f.type === "number" || f.type === "range" || f.type === "quantity_selector") {
          if (Number(val) > 0) delta = mode === "fixed" ? rate : Number(val) * rate;
        } else if (f.type === "image_upload" || f.type === "file_upload" || f.type === "multi_file_upload") {
          var count = Array.isArray(val) ? val.length : val ? 1 : 0;
          if (count > 0) delta = mode === "per_selection" ? count * rate : rate;
        } else {
          var str = val == null ? "" : String(val).trim();
          if (str.length > 0) {
            delta = mode === "per_character" ? str.length * rate : mode === "percentage" ? (basePrice * rate) / 100 : rate;
          }
        }
        if (delta > 0) {
          addOn += delta;
          breakdown.push({ label: f.label, amount: delta });
        }
      }
    });

    return { addOn: Number(addOn.toFixed(2)), breakdown: breakdown };
  }

  function sendAnalytics(ctx, payload) {
    try {
      var endpoint = (ctx.proxyBase || "/apps/customizer") + "/analytics?shop=" + encodeURIComponent(ctx.shop);
      var body = JSON.stringify(
        Object.assign(
          {
            productId: String(ctx.productId || ""),
            productTitle: ctx.productTitle || "",
            sessionId: getSessionId(),
          },
          payload,
        ),
      );
      if (navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, new Blob([body], { type: "application/json" }));
      } else {
        fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: body, keepalive: true }).catch(function () {});
      }
    } catch (e) { void e; }
  }

  function applyDesignVariables(el, design) {
    if (!design) return;
    var c = design.colors || {};
    var b = design.borders || {};
    var l = design.layout || {};
    var t = design.typography || {};
    var sw = design.swatches || {};
    var btn = design.buttons || {};

    el.style.setProperty("--pc-primary", c.primary || "#111827");
    el.style.setProperty("--pc-secondary", c.secondary || "#6b7280");
    el.style.setProperty("--pc-bg", c.background || "#ffffff");
    el.style.setProperty("--pc-border", c.border || "#d1d5db");
    el.style.setProperty("--pc-text", c.text || "#111827");
    el.style.setProperty("--pc-error", c.error || "#dc2626");
    el.style.setProperty("--pc-selected", c.selected || "#2563eb");
    el.style.setProperty("--pc-radius", (b.radius ?? 8) + "px");
    el.style.setProperty("--pc-border-width", (b.width ?? 1) + "px");
    el.style.setProperty("--pc-border-style", b.style || "solid");
    el.style.setProperty("--pc-input-height", (b.inputHeight ?? 40) + "px");
    el.style.setProperty("--pc-field-gap", (l.fieldSpacing ?? 14) + "px");
    el.style.setProperty("--pc-section-gap", (l.sectionSpacing ?? 20) + "px");
    el.style.setProperty("--pc-columns", String(l.columns || 2));
    el.style.setProperty("--pc-font-size", (t.fontSize ?? 14) + "px");
    el.style.setProperty("--pc-label-size", (t.labelSize ?? 14) + "px");
    el.style.setProperty("--pc-desc-size", (t.descriptionSize ?? 12) + "px");
    el.style.setProperty("--pc-font-weight", t.fontWeight || "600");
    el.style.setProperty("--pc-swatch-size", (sw.size ?? 36) + "px");
    el.style.setProperty(
      "--pc-swatch-radius",
      sw.shape === "circle" ? "50%" : sw.shape === "rounded" ? "8px" : "2px",
    );
    el.style.setProperty("--pc-btn-radius", (btn.borderRadius ?? 8) + "px");
  }

  function mountBlock(rootEl) {
    if (!rootEl || rootEl.dataset.pcInitialized === "true") return;
    var ctxScript = rootEl.querySelector(".pc-ext-context-json");
    var mountEl = rootEl.querySelector(".pc-ext-mount");
    if (!ctxScript || !mountEl) return;

    rootEl.dataset.pcInitialized = "true";

    var ctx;
    try {
      ctx = JSON.parse(ctxScript.textContent);
    } catch (e) {
      return;
    }

    var debug = rootEl.dataset.pcDebug === "true";
    var draftKey = SESSION_STORAGE_PREFIX + ctx.productId;
    var state = {
      optionSets: [],
      cartSettings: {},
      submissions: {},
      errors: {},
      impressionsSent: {},
      activeUploads: {},
    };

    try {
      var saved = sessionStorage.getItem(draftKey);
      if (saved) state.submissions = JSON.parse(saved) || {};
    } catch (e) { void e; }

    function persistDraft() {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(state.submissions));
      } catch (e) { void e; }
    }

    function setFieldValue(osId, key, val, fieldType) {
      if (!state.submissions[osId]) state.submissions[osId] = {};
      state.submissions[osId][key] = val;
      if (state.errors[osId]) delete state.errors[osId][key];
      persistDraft();
      sendAnalytics(ctx, {
        optionSetId: osId,
        fieldType: fieldType,
        fieldKey: key,
        eventType: "field_selection",
      });
      render();
    }

    function initializeDefaults(optionSets) {
      optionSets.forEach(function (os) {
        var osId = String(os.id || os._id);
        if (!state.submissions[osId]) state.submissions[osId] = {};
        (os.fields || []).forEach(function (f) {
          var key = f.fieldKey || f.id;
          if (state.submissions[osId][key] !== undefined) return;
          if (f.type === "dimension") {
            state.submissions[osId][key] = {
              width: f.defaultWidth || 10,
              height: f.defaultHeight || 20,
              depth: f.defaultDepth || 1,
              unit: f.unit || "cm",
            };
          } else if (f.type === "checkbox") {
            state.submissions[osId][key] = (f.options || []).filter(function (o) { return o.isDefault; }).map(function (o) { return o.value; });
          } else if (Array.isArray(f.options) && f.options.length) {
            var def = f.options.find(function (o) { return o.isDefault; });
            if (def) state.submissions[osId][key] = def.value;
          } else if (f.type === "switch") {
            state.submissions[osId][key] = Boolean(f.defaultValue);
          } else if (f.defaultValue !== undefined && f.defaultValue !== "") {
            state.submissions[osId][key] = f.defaultValue;
          }
        });
      });
    }

    function renderField(os, f, values) {
      var osId = String(os.id || os._id);
      var key = f.fieldKey || f.id;
      if (!evaluateConditions(f.conditions, values)) return null;
      if (f.hidden || f.type === "hidden") return null;

      if (f.type === "heading") {
        var h = document.createElement(f.headingLevel || "h3");
        h.className = "pc-ext-heading";
        h.textContent = f.label || "";
        return h;
      }
      if (f.type === "paragraph") {
        var p = document.createElement("p");
        p.className = "pc-ext-desc";
        p.textContent = f.content || f.label || "";
        return p;
      }
      if (f.type === "description") {
        var box = document.createElement("div");
        box.className = "pc-ext-summary";
        box.textContent = (f.label ? f.label + ": " : "") + (f.content || "");
        return box;
      }
      if (f.type === "divider") {
        var hr = document.createElement("hr");
        return hr;
      }
      if (f.type === "html") {
        var htmlWrap = document.createElement("div");
        htmlWrap.innerHTML = sanitizeHtml(f.htmlContent || "");
        return htmlWrap;
      }

      var wrap = document.createElement("div");
      wrap.className = "pc-ext-field";

      var labelEl = document.createElement("label");
      labelEl.className = "pc-ext-label";
      var labelSpan = document.createElement("span");
      labelSpan.textContent = f.label || key;
      if (f.required) {
        var req = document.createElement("span");
        req.className = "pc-ext-required";
        req.textContent = " *";
        labelSpan.appendChild(req);
      }
      labelEl.appendChild(labelSpan);
      wrap.appendChild(labelEl);

      if (f.description) {
        var desc = document.createElement("p");
        desc.className = "pc-ext-desc";
        desc.textContent = f.description;
        wrap.appendChild(desc);
      }

      var val = values[key];

      if (f.type === "text" || f.type === "email" || f.type === "phone" || f.type === "url" || f.type === "date" || f.type === "time" || f.type === "datetime" || f.type === "number") {
        var inp = document.createElement("input");
        inp.className = "pc-ext-input";
        inp.type = f.type === "datetime" ? "datetime-local" : f.type === "phone" ? "tel" : f.type;
        inp.placeholder = f.placeholder || "";
        inp.value = val == null ? "" : String(val);
        if (f.maxLength) inp.maxLength = Number(f.maxLength);
        if (f.minValue != null) inp.min = String(f.minValue);
        if (f.maxValue != null) inp.max = String(f.maxValue);
        if (f.step != null) inp.step = String(f.step);
        inp.addEventListener("change", function (e) {
          setFieldValue(osId, key, e.target.value, f.type);
        });
        wrap.appendChild(inp);
      } else if (f.type === "textarea") {
        var ta = document.createElement("textarea");
        ta.className = "pc-ext-textarea";
        ta.rows = f.rows || 3;
        ta.placeholder = f.placeholder || "";
        ta.value = val == null ? "" : String(val);
        if (f.maxLength) ta.maxLength = Number(f.maxLength);
        ta.addEventListener("change", function (e) {
          setFieldValue(osId, key, e.target.value, f.type);
        });
        wrap.appendChild(ta);
      } else if (f.type === "range") {
        var rangeRow = document.createElement("div");
        rangeRow.style.display = "flex";
        rangeRow.style.gap = "8px";
        rangeRow.style.alignItems = "center";
        var rInp = document.createElement("input");
        rInp.type = "range";
        rInp.style.flex = "1";
        rInp.min = String(f.minValue ?? 0);
        rInp.max = String(f.maxValue ?? 100);
        rInp.step = String(f.step ?? 1);
        rInp.value = String(val ?? f.defaultValue ?? 50);
        var rVal = document.createElement("span");
        rVal.textContent = (f.prefix || "") + rInp.value + (f.suffix || "");
        rInp.addEventListener("change", function (e) {
          setFieldValue(osId, key, Number(e.target.value), f.type);
        });
        rangeRow.appendChild(rInp);
        rangeRow.appendChild(rVal);
        wrap.appendChild(rangeRow);
      } else if (f.type === "quantity_selector") {
        var qtyRow = document.createElement("div");
        qtyRow.style.display = "inline-flex";
        qtyRow.style.gap = "8px";
        qtyRow.style.alignItems = "center";
        var curQty = Number(val ?? f.defaultValue ?? 1);
        var minus = document.createElement("button");
        minus.type = "button";
        minus.className = "pc-ext-choice-btn";
        minus.textContent = "−";
        minus.addEventListener("click", function () {
          setFieldValue(osId, key, Math.max(Number(f.minValue ?? 0), curQty - (Number(f.step) || 1)), f.type);
        });
        var qtyNum = document.createElement("strong");
        qtyNum.textContent = String(curQty);
        var plus = document.createElement("button");
        plus.type = "button";
        plus.className = "pc-ext-choice-btn";
        plus.textContent = "+";
        plus.addEventListener("click", function () {
          setFieldValue(osId, key, Math.min(Number(f.maxValue ?? 999), curQty + (Number(f.step) || 1)), f.type);
        });
        qtyRow.appendChild(minus);
        qtyRow.appendChild(qtyNum);
        qtyRow.appendChild(plus);
        wrap.appendChild(qtyRow);
      } else if (f.type === "dimension") {
        var dimGrid = document.createElement("div");
        dimGrid.className = "pc-ext-dim-grid";
        var dVal = val || { width: f.defaultWidth || 10, height: f.defaultHeight || 20, depth: f.defaultDepth || 1, unit: f.unit || "cm" };
        ["width", "height"].concat(f.showDepth ? ["depth"] : []).forEach(function (dimKey) {
          var dInp = document.createElement("input");
          dInp.type = "number";
          dInp.className = "pc-ext-input";
          dInp.placeholder = dimKey;
          dInp.value = dVal[dimKey] == null ? "" : String(dVal[dimKey]);
          dInp.addEventListener("change", function (e) {
            var next = Object.assign({}, dVal);
            next[dimKey] = e.target.value;
            setFieldValue(osId, key, next, f.type);
          });
          dimGrid.appendChild(dInp);
        });
        var uSel = document.createElement("select");
        uSel.className = "pc-ext-select";
        (f.allowedUnits || ["cm", "mm", "in", "ft", "m"]).forEach(function (u) {
          var optEl = document.createElement("option");
          optEl.value = u;
          optEl.textContent = u;
          if ((dVal.unit || f.unit) === u) optEl.selected = true;
          uSel.appendChild(optEl);
        });
        uSel.addEventListener("change", function (e) {
          var next = Object.assign({}, dVal, { unit: e.target.value });
          setFieldValue(osId, key, next, f.type);
        });
        dimGrid.appendChild(uSel);
        wrap.appendChild(dimGrid);
      } else if (f.type === "switch") {
        var swLabel = document.createElement("label");
        swLabel.style.display = "inline-flex";
        swLabel.style.alignItems = "center";
        swLabel.style.gap = "8px";
        var swChk = document.createElement("input");
        swChk.type = "checkbox";
        swChk.checked = Boolean(val);
        swChk.addEventListener("change", function (e) {
          setFieldValue(osId, key, e.target.checked, f.type);
        });
        var swText = document.createElement("span");
        swText.textContent = val ? f.onLabel || "Yes" : f.offLabel || "No";
        swLabel.appendChild(swChk);
        swLabel.appendChild(swText);
        wrap.appendChild(swLabel);
      } else if (f.type === "color_picker") {
        var cp = document.createElement("input");
        cp.type = "color";
        cp.value = val || "#2563eb";
        cp.addEventListener("change", function (e) {
          setFieldValue(osId, key, e.target.value, f.type);
        });
        wrap.appendChild(cp);
      } else if (f.type === "dropdown" || f.type === "dropdown_thumbnail" || f.type === "color_dropdown" || f.type === "font_picker") {
        var sel = document.createElement("select");
        sel.className = "pc-ext-select";
        var ph = document.createElement("option");
        ph.value = "";
        ph.textContent = f.placeholder || "Choose an option...";
        sel.appendChild(ph);
        (f.options || []).forEach(function (opt) {
          var oEl = document.createElement("option");
          oEl.value = opt.value;
          oEl.textContent = opt.label + (Number(opt.price) > 0 ? " (+" + formatMoney(opt.price, ctx.currency) + ")" : "");
          if (val === opt.value) oEl.selected = true;
          sel.appendChild(oEl);
        });
        sel.addEventListener("change", function (e) {
          setFieldValue(osId, key, e.target.value, f.type);
        });
        wrap.appendChild(sel);
      } else if (f.type === "radio") {
        var rWrap = document.createElement("div");
        rWrap.className = f.layout === "horizontal" ? "pc-ext-choices-row" : "pc-ext-choices-col";
        (f.options || []).forEach(function (opt) {
          var rl = document.createElement("label");
          rl.style.display = "inline-flex";
          rl.style.alignItems = "center";
          rl.style.gap = "6px";
          var ri = document.createElement("input");
          ri.type = "radio";
          ri.name = "pc_" + osId + "_" + key;
          ri.checked = val === opt.value;
          ri.addEventListener("change", function () {
            setFieldValue(osId, key, opt.value, f.type);
          });
          var rt = document.createElement("span");
          rt.textContent = opt.label + (Number(opt.price) > 0 ? " (+" + formatMoney(opt.price, ctx.currency) + ")" : "");
          rl.appendChild(ri);
          rl.appendChild(rt);
          rWrap.appendChild(rl);
        });
        wrap.appendChild(rWrap);
      } else if (f.type === "checkbox") {
        var cWrap = document.createElement("div");
        cWrap.className = f.layout === "horizontal" ? "pc-ext-choices-row" : "pc-ext-choices-col";
        var selectedArr = Array.isArray(val) ? val : [];
        (f.options || []).forEach(function (opt) {
          var cl = document.createElement("label");
          cl.style.display = "inline-flex";
          cl.style.alignItems = "center";
          cl.style.gap = "6px";
          var ci = document.createElement("input");
          ci.type = "checkbox";
          ci.checked = selectedArr.includes(opt.value);
          ci.addEventListener("change", function (e) {
            var next = e.target.checked
              ? selectedArr.concat([opt.value])
              : selectedArr.filter(function (v) { return v !== opt.value; });
            setFieldValue(osId, key, next, f.type);
          });
          var ct = document.createElement("span");
          ct.textContent = opt.label + (Number(opt.price) > 0 ? " (+" + formatMoney(opt.price, ctx.currency) + ")" : "");
          cl.appendChild(ci);
          cl.appendChild(ct);
          cWrap.appendChild(cl);
        });
        wrap.appendChild(cWrap);
      } else if (f.type === "color_swatch" || f.type === "image_swatch") {
        var swGrid = document.createElement("div");
        swGrid.className = "pc-ext-swatches";
        (f.options || []).forEach(function (opt) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "pc-ext-swatch" + (val === opt.value ? " is-selected" : "");
          btn.title = opt.label + (Number(opt.price) > 0 ? " (+" + formatMoney(opt.price, ctx.currency) + ")" : "");
          btn.style.background = opt.color || "#e5e7eb";
          if (f.type === "image_swatch" && opt.imageUrl) {
            var img = document.createElement("img");
            img.src = opt.imageUrl;
            img.alt = opt.label;
            btn.appendChild(img);
          }
          btn.addEventListener("click", function () {
            setFieldValue(osId, key, opt.value, f.type);
          });
          swGrid.appendChild(btn);
        });
        wrap.appendChild(swGrid);
      } else if (f.type === "button_selection" || f.type === "product_selector") {
        var bGrid = document.createElement("div");
        bGrid.className = "pc-ext-buttons";
        var selList = Array.isArray(val) ? val : val ? [val] : [];
        (f.options || []).forEach(function (opt) {
          var isSel = selList.includes(opt.value);
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "pc-ext-choice-btn" + (isSel ? " is-selected" : "");
          btn.textContent = opt.label + (Number(opt.price) > 0 ? " (+" + formatMoney(opt.price, ctx.currency) + ")" : "");
          btn.addEventListener("click", function () {
            if (f.allowMultiple) {
              var next = isSel ? selList.filter(function (v) { return v !== opt.value; }) : selList.concat([opt.value]);
              setFieldValue(osId, key, next, f.type);
            } else {
              setFieldValue(osId, key, opt.value, f.type);
            }
          });
          bGrid.appendChild(btn);
        });
        wrap.appendChild(bGrid);
      } else if (f.type === "image_upload" || f.type === "file_upload" || f.type === "multi_file_upload") {
        var upBox = document.createElement("div");
        upBox.className = "pc-ext-upload-box";
        var upInfo = document.createElement("div");
        upInfo.textContent = f.uploadInstructions || "Choose a file to upload";
        upBox.appendChild(upInfo);

        var fileInp = document.createElement("input");
        fileInp.type = "file";
        fileInp.multiple = f.type === "multi_file_upload";
        fileInp.style.marginTop = "8px";

        var progWrap = document.createElement("div");
        progWrap.className = "pc-ext-progress";
        progWrap.style.display = "none";
        var progBar = document.createElement("div");
        progBar.className = "pc-ext-progress-bar";
        progWrap.appendChild(progBar);

        fileInp.addEventListener("change", function (e) {
          var files = Array.from(e.target.files || []);
          if (!files.length) return;
          progWrap.style.display = "block";
          var file = files[0];
          var fd = new FormData();
          fd.append("file", file);
          fd.append("optionSetId", osId);
          fd.append("fieldId", f.id);
          fd.append("productId", String(ctx.productId || ""));

          var xhr = new XMLHttpRequest();
          state.activeUploads[key] = xhr;
          xhr.upload.addEventListener("progress", function (evt) {
            if (evt.lengthComputable) {
              progBar.style.width = Math.round((evt.loaded / evt.total) * 100) + "%";
            }
          });
          xhr.addEventListener("load", function () {
            delete state.activeUploads[key];
            progWrap.style.display = "none";
            try {
              var res = JSON.parse(xhr.responseText);
              if (res.ok && res.file) {
                if (f.type === "multi_file_upload") {
                  var prevArr = Array.isArray(val) ? val : [];
                  setFieldValue(osId, key, prevArr.concat([res.file.accessUrl]), f.type);
                } else {
                  setFieldValue(osId, key, res.file.accessUrl, f.type);
                }
              } else {
                if (!state.errors[osId]) state.errors[osId] = {};
                state.errors[osId][key] = res.error || "Upload failed";
                render();
              }
            } catch (err) {
              if (!state.errors[osId]) state.errors[osId] = {};
              state.errors[osId][key] = "Upload response error";
              render();
            }
          });
          xhr.addEventListener("error", function () {
            delete state.activeUploads[key];
            progWrap.style.display = "none";
          });
          xhr.open("POST", (ctx.proxyBase || "/apps/customizer") + "/upload?shop=" + encodeURIComponent(ctx.shop));
          xhr.send(fd);
        });

        upBox.appendChild(fileInp);
        upBox.appendChild(progWrap);

        if (val && (Array.isArray(val) ? val.length : true)) {
          var uploadedNote = document.createElement("div");
          uploadedNote.style.marginTop = "6px";
          uploadedNote.style.fontSize = "12px";
          uploadedNote.textContent = Array.isArray(val) ? val.length + " file(s) uploaded" : "File uploaded ✓";
          var remBtn = document.createElement("button");
          remBtn.type = "button";
          remBtn.className = "pc-ext-choice-btn";
          remBtn.style.marginLeft = "8px";
          remBtn.style.padding = "2px 8px";
          remBtn.textContent = "Remove";
          remBtn.addEventListener("click", function () {
            setFieldValue(osId, key, f.type === "multi_file_upload" ? [] : "", f.type);
          });
          uploadedNote.appendChild(remBtn);
          upBox.appendChild(uploadedNote);
        }

        wrap.appendChild(upBox);
      }

      if (f.helpText) {
        var help = document.createElement("p");
        help.className = "pc-ext-help";
        help.textContent = f.helpText;
        wrap.appendChild(help);
      }

      if (state.errors[osId] && state.errors[osId][key]) {
        var errEl = document.createElement("div");
        errEl.className = "pc-ext-error";
        errEl.textContent = state.errors[osId][key];
        wrap.appendChild(errEl);
      }

      return wrap;
    }

    function render() {
      mountEl.innerHTML = "";
      if (!state.optionSets.length) return;

      var headingText = rootEl.dataset.pcHeading;
      if (headingText) {
        var h = document.createElement("h3");
        h.className = "pc-ext-heading";
        h.textContent = headingText;
        mountEl.appendChild(h);
      }

      var basePrice = Number(ctx.basePriceCents || 0) / 100;

      state.optionSets.forEach(function (os) {
        var osId = String(os.id || os._id);
        var values = state.submissions[osId] || {};

        if (!state.impressionsSent[osId]) {
          state.impressionsSent[osId] = true;
          sendAnalytics(ctx, { optionSetId: osId, optionSetName: os.name, eventType: "impression" });
        }

        var setWrap = document.createElement("div");
        setWrap.className = "pc-ext-set";
        applyDesignVariables(setWrap, os.designSettings);

        var groups = os.groups || [];
        var groupMap = new Map(groups.map(function (g) { return [g.id, g]; }));

        groups.forEach(function (grp) {
          if (!evaluateConditions(grp.conditions, values)) return;
          var grpBox = document.createElement("div");
          grpBox.className = "pc-ext-group";
          var grpTitle = document.createElement("div");
          grpTitle.style.fontWeight = "700";
          grpTitle.textContent = grp.name;
          grpBox.appendChild(grpTitle);
          var grpBody = document.createElement("div");
          grpBody.className = "pc-ext-group-body";
          (os.fields || [])
            .filter(function (f) { return f.groupId === grp.id; })
            .forEach(function (f) {
              var el = renderField(os, f, values);
              if (el) grpBody.appendChild(el);
            });
          grpBox.appendChild(grpBody);
          setWrap.appendChild(grpBox);
        });

        var ungrouped = (os.fields || []).filter(function (f) { return !f.groupId || !groupMap.has(f.groupId); });
        var mode = os.designSettings && os.designSettings.layout && os.designSettings.layout.mode;
        var container = document.createElement("div");
        container.className = mode === "grid" ? "pc-ext-grid" : mode === "horizontal" ? "pc-ext-horizontal" : "pc-ext-set";
        ungrouped.forEach(function (f) {
          var el = renderField(os, f, values);
          if (el) container.appendChild(el);
        });
        setWrap.appendChild(container);

        var est = calculateEstimate(os, values, basePrice);
        if (os.calculationSettings && os.calculationSettings.enabled !== false && est.addOn > 0) {
          var sumBox = document.createElement("div");
          sumBox.className = "pc-ext-summary";
          var r1 = document.createElement("div");
          r1.className = "pc-ext-summary-row";
          r1.innerHTML =
            "<strong>" +
            (os.calculationSettings.pricingMode === "linked_variant"
              ? "Customization add-on (applied in cart)"
              : "Estimated customization add-on") +
            "</strong><strong>+" +
            formatMoney(est.addOn, ctx.currency) +
            "</strong>";
          sumBox.appendChild(r1);
          setWrap.appendChild(sumBox);
        }

        mountEl.appendChild(setWrap);
      });
    }

    function attachProductFormHandler() {
      var section = rootEl.closest("section, .shopify-section, main, body") || document;
      var form = section.querySelector('form[action*="/cart/add"]');
      if (!form || form.dataset.pcHooked === "true") return;
      form.dataset.pcHooked = "true";

      var variantInput = form.querySelector('[name="id"]');
      if (variantInput) {
        variantInput.addEventListener("change", function (e) {
          ctx.selectedVariantId = e.target.value;
        });
      }

      form.addEventListener("submit", function (evt) {
        if (!state.optionSets.length) return;
        evt.preventDefault();
        evt.stopImmediatePropagation();

        var calcUrl = (ctx.proxyBase || "/apps/customizer") + "/calculate?shop=" + encodeURIComponent(ctx.shop);
        var qtyInput = form.querySelector('[name="quantity"]');
        var qty = Math.max(1, Number(qtyInput ? qtyInput.value : 1) || 1);

        fetch(calcUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: String(ctx.productId),
            collectionIds: String(ctx.collectionIds || "").split(",").filter(Boolean),
            baseProductPrice: Number(ctx.basePriceCents || 0) / 100,
            quantity: qty,
            submissions: state.submissions,
          }),
        })
          .then(function (r) { return r.json(); })
          .then(function (calcRes) {
            if (!calcRes.ok || calcRes.valid === false) {
              state.errors = calcRes.validationErrors || {};
              sendAnalytics(ctx, { eventType: "validation_failure" });
              render();
              return;
            }

            var customGroupId = "cust_" + Date.now();
            var props = { _customization_id: customGroupId };

            state.optionSets.forEach(function (os) {
              var osId = String(os.id || os._id);
              var vals = state.submissions[osId] || {};
              (os.fields || []).forEach(function (f) {
                var key = f.fieldKey || f.id;
                if (!evaluateConditions(f.conditions, vals)) return;
                var v = vals[key];
                if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return;
                var propName = (state.cartSettings.propertyPrefix || "") + (f.label || key);
                props[propName] = typeof v === "object" && !Array.isArray(v)
                  ? [v.width, v.height, v.depth].filter(Boolean).join("×") + " " + (v.unit || "")
                  : Array.isArray(v)
                    ? v.join(", ")
                    : String(v);
              });
            });

            if (calcRes.addOnPerUnit > 0) {
              props[calcRes.pricingAppliedInCart ? "_Customization Add-On" : "_Estimated Customization"] =
                "+" + formatMoney(calcRes.addOnPerUnit, ctx.currency);
            }

            var mainVariantId = Number((form.querySelector('[name="id"]') || {}).value || ctx.selectedVariantId);
            var itemsToAdd = [{ id: mainVariantId, quantity: qty, properties: props }];

            (calcRes.addonItems || []).forEach(function (addon) {
              itemsToAdd.push({
                id: Number(addon.variantId),
                quantity: Number(addon.quantity || qty),
                properties: {
                  _customization_id: customGroupId,
                  _addon_for: ctx.productTitle || String(ctx.productId),
                  _addon_label: addon.label || "Customization Add-On",
                },
              });
            });

            sendAnalytics(ctx, { eventType: "customization_completed" });
            sendAnalytics(ctx, { eventType: "add_to_cart" });

            return fetch((window.Shopify?.routes?.root || "/") + "cart/add.js", {
              method: "POST",
              headers: { "Content-Type": "application/json", Accept: "application/json" },
              body: JSON.stringify({ items: itemsToAdd }),
            }).then(function (cartResp) {
              if (!cartResp.ok) throw new Error("Cart add failed");
              try { sessionStorage.removeItem(draftKey); } catch (e) { void e; }
              document.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
              document.dispatchEvent(new CustomEvent("ajaxCart:updated", { bubbles: true }));
              var cartDrawer = document.querySelector("cart-drawer");
              if (cartDrawer && typeof cartDrawer.open === "function") {
                cartDrawer.open();
              } else {
                window.location.href = (window.Shopify?.routes?.root || "/") + "cart";
              }
            });
          })
          .catch(function (err) {
            if (debug) console.error("[ProductCustomizer]", err);
          });
      }, true);
    }

    // 1. Immediate render from $app metafield snapshot if present
    if (ctx.shopConfig && ctx.shopConfig.storefrontEnabled !== false && Array.isArray(ctx.shopConfig.optionSets)) {
      state.cartSettings = ctx.shopConfig.cartSettings || {};
      state.optionSets = resolveMatchingOptionSets(
        ctx.shopConfig.optionSets,
        ctx.productId,
        String(ctx.collectionIds || "").split(",").filter(Boolean),
      );
      initializeDefaults(state.optionSets);
      render();
      attachProductFormHandler();
    }

    // 2. Refresh dynamically from App Proxy (supports dynamic collection updates & latest published config)
    var configUrl =
      (ctx.proxyBase || "/apps/customizer") +
      "/config?shop=" +
      encodeURIComponent(ctx.shop) +
      "&productId=" +
      encodeURIComponent(ctx.productId) +
      "&collectionIds=" +
      encodeURIComponent(ctx.collectionIds || "");

    fetch(configUrl)
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data || !data.ok) return;
        if (!data.enabled) {
          state.optionSets = [];
          render();
          return;
        }
        state.cartSettings = data.cartSettings || {};
        state.optionSets = data.optionSets || [];
        initializeDefaults(state.optionSets);
        render();
        attachProductFormHandler();
      })
      .catch(function (err) {
        if (debug) console.warn("[ProductCustomizer] proxy config fallback:", err);
      });
  }

  function scanAndMount() {
    document.querySelectorAll(".pc-ext-root").forEach(mountBlock);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scanAndMount);
  } else {
    scanAndMount();
  }

  document.addEventListener("shopify:section:load", scanAndMount);
})();
